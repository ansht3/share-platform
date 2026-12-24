import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

describe('@auth-security: OTP, RS256 JWT, refresh rotation & DTO scrubbing', () => {
  let closeFn: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeFn) {
      await closeFn();
      closeFn = null;
    }
  });

  it('completes OTP auth, rotates refresh token, revokes family on replay, and scrubs homeLocation', async () => {
    const { app } = await buildApp({ nodeEnv: 'test', storageMode: 'memory' });
    closeFn = () => app.close();

    const phone = '+14155550101';
    const deviceFingerprint = 'iphone-16-pro-fp-001';

    const otpReq = await app.inject({
      method: 'POST',
      url: '/v1/auth/otp/request',
      payload: { phone },
    });
    expect(otpReq.statusCode).toBe(200);

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/otp/verify',
      payload: {
        phone,
        code: '123456',
        displayName: 'Maya',
        deviceFingerprint,
        homeLocation: { lat: 40.6712, lng: -73.9818 },
      },
    });
    expect(verifyRes.statusCode).toBe(200);
    const body1 = verifyRes.json();
    expect(body1.accessToken).toBeTruthy();
    expect(body1.refreshToken).toBeTruthy();
    expect(body1.user.homeLocation).toBeUndefined();
    expect(body1.user.phoneHash).toBeUndefined();

    // Rotate refresh token
    const rotRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      payload: { refreshToken: body1.refreshToken, deviceFingerprint },
    });
    expect(rotRes.statusCode).toBe(200);
    const body2 = rotRes.json();
    expect(body2.refreshToken).not.toBe(body1.refreshToken);

    // Replay old refresh token -> triggers family revocation
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      payload: { refreshToken: body1.refreshToken, deviceFingerprint },
    });
    expect(replayRes.statusCode).toBe(401);
    expect(replayRes.json().error).toBe('token_reuse_detected');

    // Subsequent use of rotated token must also fail because entire family was revoked
    const afterRevokeRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      payload: { refreshToken: body2.refreshToken, deviceFingerprint },
    });
    expect(afterRevokeRes.statusCode).toBe(401);
  });
});
