import crypto from 'node:crypto';
import type { UserRole } from '@pass-it-on/shared';
import type { AppConfig } from './config.js';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  sid: string;
  iss: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export class CryptoService {
  private readonly pepper: string;
  private readonly encKey: Buffer;
  private readonly privateKeyPem: string;
  private readonly publicKeyPem: string;
  private readonly issuer: string;
  private readonly accessTtlSeconds: number;

  constructor(config: AppConfig) {
    this.pepper = config.phoneHmacPepper;
    this.encKey = Buffer.from(config.piiEncryptionKey, 'hex').subarray(0, 32);
    this.privateKeyPem = config.jwtPrivateKeyPem;
    this.publicKeyPem = config.jwtPublicKeyPem;
    this.issuer = config.jwtIssuer;
    this.accessTtlSeconds = config.accessTokenTtlSeconds;
  }

  /**
   * Peppered HMAC-SHA256 digest of a phone number for lookup without plaintext storage.
   */
  public hashPhone(phoneE164: string): string {
    return crypto.createHmac('sha256', this.pepper).update(phoneE164.trim()).digest('hex');
  }

  /**
   * SHA-256 digest for opaque refresh tokens and device fingerprints.
   */
  public sha256(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  /**
   * Generates a cryptographically strong opaque token.
   */
  public generateOpaqueToken(bytes = 48): string {
    return crypto.randomBytes(bytes).toString('base64url');
  }

  /**
   * AES-256-GCM authenticated encryption for sensitive PII fields.
   */
  public encryptPii(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  public decryptPii(ciphertext: string): string {
    const [ivHex, tagHex, dataHex] = ciphertext.split(':');
    if (!ivHex || !tagHex || !dataHex) {
      throw new Error('Malformed encrypted PII payload');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  /**
   * Issues a short-lived RS256-signed JWT access token.
   */
  public signAccessToken(claims: { sub: string; role: UserRole; sid: string }): {
    token: string;
    expiresInSeconds: number;
  } {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const payload: AccessTokenPayload = {
      sub: claims.sub,
      role: claims.role,
      sid: claims.sid,
      iss: this.issuer,
      iat: now,
      exp: now + this.accessTtlSeconds,
    };

    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedPayload = base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), this.privateKeyPem);
    return {
      token: `${signingInput}.${base64UrlEncode(signature)}`,
      expiresInSeconds: this.accessTtlSeconds,
    };
  }

  /**
   * Verifies an RS256-signed JWT access token and returns its typed payload.
   */
  public verifyAccessToken(token: string): AccessTokenPayload | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSig] = parts;
    if (!encodedHeader || !encodedPayload || !encodedSig) return null;

    try {
      const header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8')) as { alg?: string };
      if (header.alg !== 'RS256') return null;

      const signingInput = `${encodedHeader}.${encodedPayload}`;
      const signature = base64UrlDecode(encodedSig);
      const valid = crypto.verify(
        'RSA-SHA256',
        Buffer.from(signingInput, 'utf8'),
        this.publicKeyPem,
        signature,
      );
      if (!valid) return null;

      const payload = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8')) as AccessTokenPayload;
      const now = Math.floor(Date.now() / 1000);
      if (payload.iss !== this.issuer || payload.exp <= now) return null;

      return payload;
    } catch {
      return null;
    }
  }
}
