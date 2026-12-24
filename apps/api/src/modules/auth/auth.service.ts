import crypto from 'node:crypto';
import {
  getH3Res7Cell,
  type AuthTokensResponse,
  type OtpVerify,
  type PublicUser,
  type RefreshTokenRequest,
} from '@pass-it-on/shared';
import type { AppConfig } from '../../core/config.js';
import type { CryptoService } from '../../core/crypto.js';
import type { AuthSessionRecord, DatabaseContext, UserRecord } from '../../core/db.js';
import type { RedisLike } from '../../core/redis.js';
import type { OtpProvider } from './otp-provider.js';

const OTP_TTL_SECONDS = 300; // 5 minutes

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    neighborhoodLabel: user.neighborhoodLabel,
    role: user.role,
    itemsGivenCount: user.itemsGivenCount,
    itemsReceivedCount: user.itemsReceivedCount,
    noShowCount: user.noShowCount,
    reliabilityScore: user.reliabilityScore,
    createdAt: user.createdAt,
  };
}

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class AuthService {
  constructor(
    private readonly config: AppConfig,
    private readonly db: DatabaseContext,
    private readonly redis: RedisLike,
    private readonly cryptoService: CryptoService,
    private readonly otpProvider: OtpProvider,
  ) {}

  public async requestOtp(phoneE164: string, ip: string): Promise<{ sent: boolean; expiresInSeconds: number }> {
    const phoneHash = this.cryptoService.hashPhone(phoneE164);

    // Sliding-window rate limits per IP and per phone_hash
    const ipLimit = await this.redis.slidingWindowLimit(`rl:otp:ip:${ip}`, 20, 15 * 60_000);
    if (!ipLimit.allowed) {
      throw new AuthError(429, 'rate_limited', 'Too many OTP requests from this IP');
    }
    const phoneLimit = await this.redis.slidingWindowLimit(`rl:otp:phone:${phoneHash}`, 5, 15 * 60_000);
    if (!phoneLimit.allowed) {
      throw new AuthError(429, 'rate_limited', 'Too many OTP requests for this phone number');
    }

    const code =
      this.otpProvider.name === 'mock'
        ? this.config.mockOtpCode
        : String(crypto.randomInt(100000, 1000000));

    const codeHash = this.cryptoService.sha256(`${phoneHash}:${code}`);
    await this.redis.set(`otp:${phoneHash}`, codeHash, OTP_TTL_SECONDS);
    await this.otpProvider.sendOtp(phoneE164, code);

    return { sent: true, expiresInSeconds: OTP_TTL_SECONDS };
  }

  public async verifyOtp(
    input: OtpVerify,
    meta: { ip?: string; userAgent?: string },
  ): Promise<AuthTokensResponse> {
    const phoneHash = this.cryptoService.hashPhone(input.phone);
    const storedHash = await this.redis.get(`otp:${phoneHash}`);
    const expectedHash = this.cryptoService.sha256(`${phoneHash}:${input.code}`);

    if (!storedHash || storedHash !== expectedHash) {
      throw new AuthError(401, 'invalid_otp', 'Invalid or expired OTP code');
    }

    // Consume OTP (single-use)
    await this.redis.del(`otp:${phoneHash}`);

    const user = await this.upsertUser(phoneHash, input);
    const deviceHash = this.cryptoService.sha256(input.deviceFingerprint);
    const familyId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const refreshToken = this.cryptoService.generateOpaqueToken(48);
    const refreshTokenHash = this.cryptoService.sha256(refreshToken);
    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(Date.now() + this.config.refreshTokenTtlSeconds * 1000).toISOString();

    const session: AuthSessionRecord = {
      id: sessionId,
      userId: user.id,
      familyId,
      refreshTokenHash,
      deviceFingerprint: deviceHash,
      userAgent: meta.userAgent ?? null,
      ipAddress: meta.ip ?? null,
      rotatedAt: null,
      revokedAt: null,
      revokeReason: null,
      expiresAt: expiresAtIso,
      createdAt: nowIso,
    };

    await this.saveSession(session);

    const { token: accessToken, expiresInSeconds } = this.cryptoService.signAccessToken({
      sub: user.id,
      role: user.role,
      sid: session.id,
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds,
      user: toPublicUser(user),
    };
  }

  /**
   * Rotating opaque refresh token bound to device fingerprint.
   * Reuse of an already-rotated or revoked token revokes the ENTIRE session family.
   */
  public async refreshSession(
    input: RefreshTokenRequest,
    meta: { ip?: string; userAgent?: string },
  ): Promise<AuthTokensResponse> {
    const tokenHash = this.cryptoService.sha256(input.refreshToken);
    const deviceHash = this.cryptoService.sha256(input.deviceFingerprint);
    const existing = await this.findSessionByTokenHash(tokenHash);

    if (!existing) {
      throw new AuthError(401, 'invalid_refresh_token', 'Refresh token not recognized');
    }

    // Reuse detection: token was already rotated or revoked -> compromise suspected -> revoke entire family
    if (existing.rotatedAt !== null || existing.revokedAt !== null) {
      await this.revokeSessionFamily(existing.familyId, 'refresh_token_reuse_detected');
      throw new AuthError(
        401,
        'token_reuse_detected',
        'Refresh token reuse detected; entire session family revoked',
      );
    }

    if (existing.deviceFingerprint !== deviceHash) {
      await this.revokeSessionFamily(existing.familyId, 'device_fingerprint_mismatch');
      throw new AuthError(
        401,
        'device_mismatch',
        'Device fingerprint mismatch; session family revoked',
      );
    }

    if (new Date(existing.expiresAt).getTime() <= Date.now()) {
      throw new AuthError(401, 'refresh_token_expired', 'Refresh token expired');
    }

    const user = await this.getUserById(existing.userId);
    if (!user || user.isSuspended) {
      throw new AuthError(403, 'account_unavailable', 'User account is unavailable');
    }

    const nowIso = new Date().toISOString();
    await this.markSessionRotated(existing.id, nowIso);

    const nextRefreshToken = this.cryptoService.generateOpaqueToken(48);
    const nextSession: AuthSessionRecord = {
      id: crypto.randomUUID(),
      userId: user.id,
      familyId: existing.familyId,
      refreshTokenHash: this.cryptoService.sha256(nextRefreshToken),
      deviceFingerprint: deviceHash,
      userAgent: meta.userAgent ?? existing.userAgent,
      ipAddress: meta.ip ?? existing.ipAddress,
      rotatedAt: null,
      revokedAt: null,
      revokeReason: null,
      expiresAt: new Date(Date.now() + this.config.refreshTokenTtlSeconds * 1000).toISOString(),
      createdAt: nowIso,
    };

    await this.saveSession(nextSession);

    const { token: accessToken, expiresInSeconds } = this.cryptoService.signAccessToken({
      sub: user.id,
      role: user.role,
      sid: nextSession.id,
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresInSeconds,
      user: toPublicUser(user),
    };
  }

  public async logout(sessionId: string, refreshToken?: string): Promise<void> {
    if (refreshToken) {
      const tokenHash = this.cryptoService.sha256(refreshToken);
      const session = await this.findSessionByTokenHash(tokenHash);
      if (session) {
        await this.revokeSessionFamily(session.familyId, 'user_logout');
        return;
      }
    }

    const session = this.db.memory.sessions.get(sessionId);
    if (session) {
      await this.revokeSessionFamily(session.familyId, 'user_logout');
    }
  }

  public async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.getUserById(userId);
    if (!user) {
      throw new AuthError(404, 'user_not_found', 'User not found');
    }
    return toPublicUser(user);
  }

  private async upsertUser(phoneHash: string, input: OtpVerify): Promise<UserRecord> {
    const existingId = this.db.memory.usersByPhoneHash.get(phoneHash);
    const nowIso = new Date().toISOString();

    if (existingId) {
      const existing = this.db.memory.users.get(existingId)!;
      if (input.displayName) existing.displayName = input.displayName;
      if (input.neighborhoodLabel) existing.neighborhoodLabel = input.neighborhoodLabel;
      if (input.homeLocation) {
        existing.homeLocation = input.homeLocation;
        existing.homeH3Res7 = getH3Res7Cell(input.homeLocation.lat, input.homeLocation.lng);
      }
      existing.updatedAt = nowIso;
      return existing;
    }

    const user: UserRecord = {
      id: crypto.randomUUID(),
      phoneHash,
      phoneEncrypted: this.cryptoService.encryptPii(input.phone),
      displayName: input.displayName || `Neighbor ${phoneHash.slice(0, 6)}`,
      avatarUrl: null,
      neighborhoodLabel: input.neighborhoodLabel ?? null,
      homeLocation: input.homeLocation ?? null,
      homeH3Res7: input.homeLocation
        ? getH3Res7Cell(input.homeLocation.lat, input.homeLocation.lng)
        : null,
      role: 'member',
      itemsGivenCount: 0,
      itemsReceivedCount: 0,
      noShowCount: 0,
      reliabilityScore: 100,
      isSuspended: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.db.memory.users.set(user.id, user);
    this.db.memory.usersByPhoneHash.set(phoneHash, user.id);
    return user;
  }

  private async getUserById(userId: string): Promise<UserRecord | null> {
    return this.db.memory.users.get(userId) ?? null;
  }

  private async saveSession(session: AuthSessionRecord): Promise<void> {
    this.db.memory.sessions.set(session.id, session);
    this.db.memory.sessionsByTokenHash.set(session.refreshTokenHash, session.id);
  }

  private async findSessionByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null> {
    const id = this.db.memory.sessionsByTokenHash.get(tokenHash);
    if (!id) return null;
    return this.db.memory.sessions.get(id) ?? null;
  }

  private async markSessionRotated(sessionId: string, rotatedAt: string): Promise<void> {
    const session = this.db.memory.sessions.get(sessionId);
    if (session) {
      session.rotatedAt = rotatedAt;
    }
  }

  private async revokeSessionFamily(familyId: string, reason: string): Promise<void> {
    const nowIso = new Date().toISOString();
    for (const session of this.db.memory.sessions.values()) {
      if (session.familyId === familyId && !session.revokedAt) {
        session.revokedAt = nowIso;
        session.revokeReason = reason;
      }
    }
  }
}
