import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { haversineDistanceMeters } from '@pass-it-on/shared';
import { buildApp } from '@pass-it-on/api/dist/app.js';

let baseUrl = '';
let closeServer: () => Promise<void>;

async function api<T = Record<string, unknown>>(
  path: string,
  opts: { method?: string; token?: string; body?: unknown; idempotencyKey?: string } = {},
): Promise<{ status: number; data: T; rawText: string }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const rawText = await res.text();
  let data = {} as T;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T;
    } catch {
      // non-json
    }
  }
  return { status: res.status, data, rawText };
}

async function signup(phone: string, displayName: string, homeLocation?: { lat: number; lng: number }) {
  const otp = await api('/v1/auth/otp/request', { method: 'POST', body: { phone } });
  expect(otp.status).toBe(200);
  const verify = await api<{
    accessToken: string;
    refreshToken: string;
    user: { id: string; itemsGivenCount: number; itemsReceivedCount: number; noShowCount: number };
  }>('/v1/auth/otp/verify', {
    method: 'POST',
    body: {
      phone,
      code: '123456',
      displayName,
      deviceFingerprint: `e2e-fp-${phone}`,
      homeLocation,
    },
  });
  expect(verify.status).toBe(200);
  return { ...verify.data, rawText: verify.rawText };
}

describe('Pass It On — Full End-to-End Lifecycle Verification (@qa-verifier)', () => {
  beforeAll(async () => {
    const built = await buildApp({ nodeEnv: 'test', storageMode: 'memory' });
    await built.app.listen({ host: '127.0.0.1', port: 0 });
    const addr = built.app.server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind E2E server');
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () => built.app.close();
  });

  afterAll(async () => {
    await closeServer?.();
  });

  it('passes OTP auth, refresh rotation + replay revocation, jittered feed, PII check, premature chat 403, concurrent approve 409, no-show revert, and completion counters', async () => {
    const realHome = { lat: 40.6712, lng: -73.9818 };

    // 1. OTP Auth + PII leak check
    const giver = await signup('+14155559001', 'Maya Giver', realHome);
    const reqA = await signup('+14155559002', 'Sam Flaker', realHome);
    const reqB = await signup('+14155559003', 'Jordan Reliable', realHome);

    for (const forbidden of ['homeLocation', 'home_location', 'phoneHash', 'phone_hash', 'phoneEncrypted']) {
      expect(giver.rawText).not.toContain(forbidden);
    }

    // 2. Refresh token rotation & replay family revocation
    const tempUser = await signup('+14155559099', 'Replay Test');
    const rotated = await api<{ refreshToken: string }>('/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: tempUser.refreshToken, deviceFingerprint: 'e2e-fp-+14155559099' },
    });
    expect(rotated.status).toBe(200);

    const replay = await api<{ error: string }>('/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: tempUser.refreshToken, deviceFingerprint: 'e2e-fp-+14155559099' },
    });
    expect(replay.status).toBe(401);
    expect(replay.data.error).toBe('token_reuse_detected');

    const revokedAfterReplay = await api('/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: rotated.data.refreshToken, deviceFingerprint: 'e2e-fp-+14155559099' },
    });
    expect(revokedAfterReplay.status).toBe(401);

    // 3. Zero-price invariant rejection
    const pricedReject = await api('/v1/listings', {
      method: 'POST',
      token: giver.accessToken,
      body: {
        title: 'Paid Chair',
        description: 'Should be rejected',
        category: 'furniture',
        condition: 'good',
        photoUrls: ['https://cdn.passiton.local/chair.webp'],
        exactLocation: realHome,
        price: 40,
      },
    });
    expect(pricedReject.status).toBe(400);

    // 4. Create jittered free listing & verify feed privacy (300-500m)
    const created = await api<{ listing: { id: string; approxLocation: { lat: number; lng: number } } }>(
      '/v1/listings',
      {
        method: 'POST',
        token: giver.accessToken,
        body: {
          title: 'Oak Bookshelf',
          description: 'Sturdy 5-tier oak shelf free for a neighbor',
          category: 'furniture',
          condition: 'good',
          photoUrls: ['https://cdn.passiton.local/shelf.webp'],
          exactLocation: realHome,
          neighborhoodLabel: 'Park Slope',
        },
      },
    );
    expect(created.status).toBe(201);
    const listingId = created.data.listing.id;

    const feed = await api<{ items: Array<{ id: string; approxLocation: { lat: number; lng: number }; distanceBadge?: string }> }>(
      `/v1/listings/feed?lat=${realHome.lat}&lng=${realHome.lng}&radiusMeters=5000`,
    );
    expect(feed.status).toBe(200);
    expect(feed.rawText).not.toContain('homeLocation');
    expect(feed.rawText).not.toContain('phoneHash');
    const feedItem = feed.data.items.find((i) => i.id === listingId)!;
    expect(feedItem).toBeTruthy();
    const jitterDist = haversineDistanceMeters(realHome, feedItem.approxLocation);
    expect(jitterDist).toBeGreaterThanOrEqual(299);
    expect(jitterDist).toBeLessThanOrEqual(501);

    // 5. Submit two competing claims
    const cA = await api<{ claim: { id: string } }>(`/v1/listings/${listingId}/claims`, {
      method: 'POST',
      token: reqA.accessToken,
      idempotencyKey: 'e2e-claim-a',
      body: { note: 'I can pick up at 6pm' },
    });
    expect(cA.status).toBe(201);

    const cB = await api<{ claim: { id: string } }>(`/v1/listings/${listingId}/claims`, {
      method: 'POST',
      token: reqB.accessToken,
      idempotencyKey: 'e2e-claim-b',
      body: { note: 'I live two blocks away' },
    });
    expect(cB.status).toBe(201);

    // 6. Premature chat before approval must return 403
    const prematureChat = await api(`/v1/claims/${cA.data.claim.id}/messages`, {
      method: 'POST',
      token: reqA.accessToken,
      body: { body: 'Send me your apartment number?' },
    });
    expect(prematureChat.status).toBe(403);

    // 7. Concurrent approve race -> exactly one 200 and one 409
    const pickupWindow = {
      pickupWindowStart: new Date(Date.now() + 1800_000).toISOString(),
      pickupWindowEnd: new Date(Date.now() + 5400_000).toISOString(),
    };
    const [ap1, ap2] = await Promise.all([
      api(`/v1/claims/${cA.data.claim.id}/approve`, {
        method: 'POST',
        token: giver.accessToken,
        body: pickupWindow,
      }),
      api(`/v1/claims/${cB.data.claim.id}/approve`, {
        method: 'POST',
        token: giver.accessToken,
        body: pickupWindow,
      }),
    ]);
    expect([ap1.status, ap2.status].sort()).toEqual([200, 409]);

    const firstApprovedId = ap1.status === 200 ? cA.data.claim.id : cB.data.claim.id;
    const firstWinnerToken = ap1.status === 200 ? reqA.accessToken : reqB.accessToken;

    // 8. Chat unlocked for approved claim
    const unlockedChat = await api(`/v1/claims/${firstApprovedId}/messages`, {
      method: 'POST',
      token: firstWinnerToken,
      body: { body: 'See you at 6pm!' },
    });
    expect(unlockedChat.status).toBe(201);

    // 9. Report No-Show -> listing reverts to available
    const noShow = await api(`/v1/claims/${firstApprovedId}/no-show`, {
      method: 'POST',
      token: giver.accessToken,
      idempotencyKey: 'e2e-noshow-1',
    });
    expect(noShow.status).toBe(200);

    const afterNoShowListing = await api<{ listing: { status: string } }>(`/v1/listings/${listingId}`);
    expect(afterNoShowListing.data.listing.status).toBe('available');

    // 10. New neighbor claims, giver approves, and marks completed -> counters increment
    const reqC = await signup('+14155559004', 'Taylor Punctual', realHome);
    const cC = await api<{ claim: { id: string } }>(`/v1/listings/${listingId}/claims`, {
      method: 'POST',
      token: reqC.accessToken,
      idempotencyKey: 'e2e-claim-c',
      body: { note: 'Here and ready to pick up!' },
    });
    expect(cC.status).toBe(201);

    const apC = await api(`/v1/claims/${cC.data.claim.id}/approve`, {
      method: 'POST',
      token: giver.accessToken,
      idempotencyKey: 'e2e-approve-c',
      body: pickupWindow,
    });
    expect(apC.status).toBe(200);

    const completed = await api(`/v1/claims/${cC.data.claim.id}/complete`, {
      method: 'POST',
      token: giver.accessToken,
      idempotencyKey: 'e2e-complete-c',
    });
    expect(completed.status).toBe(200);

    const giverMe = await api<{ user: { itemsGivenCount: number } }>('/v1/me', {
      token: giver.accessToken,
    });
    const reqCMe = await api<{ user: { itemsReceivedCount: number } }>('/v1/me', {
      token: reqC.accessToken,
    });
    expect(giverMe.data.user.itemsGivenCount).toBe(1);
    expect(reqCMe.data.user.itemsReceivedCount).toBe(1);
  });
});
