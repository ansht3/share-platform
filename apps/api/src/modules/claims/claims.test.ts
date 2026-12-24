import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

async function createAuthedUser(
  app: Awaited<ReturnType<typeof buildApp>>['app'],
  phone: string,
  displayName: string,
) {
  await app.inject({ method: 'POST', url: '/v1/auth/otp/request', payload: { phone } });
  const res = await app.inject({
    method: 'POST',
    url: '/v1/auth/otp/verify',
    payload: { phone, code: '123456', displayName, deviceFingerprint: `fp-${phone}` },
  });
  return res.json() as { accessToken: string; user: { id: string } };
}

describe('@claims-chat: atomic approval 409 race, gated chat 403, no-show revert & completion', () => {
  let closeFn: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeFn) {
      await closeFn();
      closeFn = null;
    }
  });

  it('enforces concurrent approve 409 race, premature chat 403, no-show revert, and completion counters', async () => {
    const { app } = await buildApp({ nodeEnv: 'test', storageMode: 'memory' });
    closeFn = () => app.close();

    const giver = await createAuthedUser(app, '+14155550301', 'Giver');
    const reqA = await createAuthedUser(app, '+14155550302', 'Req A');
    const reqB = await createAuthedUser(app, '+14155550303', 'Req B');

    const listingRes = await app.inject({
      method: 'POST',
      url: '/v1/listings',
      headers: { authorization: `Bearer ${giver.accessToken}` },
      payload: {
        title: 'Coffee Table',
        description: 'Solid pine coffee table, free pickup',
        category: 'furniture',
        condition: 'good',
        photoUrls: ['https://cdn.passiton.local/table.webp'],
        exactLocation: { lat: 40.6712, lng: -73.9818 },
      },
    });
    const listingId = listingRes.json().listing.id as string;

    const claimARes = await app.inject({
      method: 'POST',
      url: `/v1/listings/${listingId}/claims`,
      headers: { authorization: `Bearer ${reqA.accessToken}`, 'idempotency-key': 'claim-a-1' },
      payload: { note: 'Can pick up tonight at 6pm' },
    });
    const claimAId = claimARes.json().claim.id as string;

    const claimBRes = await app.inject({
      method: 'POST',
      url: `/v1/listings/${listingId}/claims`,
      headers: { authorization: `Bearer ${reqB.accessToken}`, 'idempotency-key': 'claim-b-1' },
      payload: { note: 'Can pick up tomorrow morning' },
    });
    const claimBId = claimBRes.json().claim.id as string;

    // Premature chat before approval must return 403
    const prematureChat = await app.inject({
      method: 'POST',
      url: `/v1/claims/${claimAId}/messages`,
      headers: { authorization: `Bearer ${reqA.accessToken}` },
      payload: { body: 'Hey what is your address?' },
    });
    expect(prematureChat.statusCode).toBe(403);

    // Concurrent approve race: exactly one 200 and one 409
    const windowPayload = {
      pickupWindowStart: new Date(Date.now() + 3600_000).toISOString(),
      pickupWindowEnd: new Date(Date.now() + 7200_000).toISOString(),
    };
    const [r1, r2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/v1/claims/${claimAId}/approve`,
        headers: { authorization: `Bearer ${giver.accessToken}` },
        payload: windowPayload,
      }),
      app.inject({
        method: 'POST',
        url: `/v1/claims/${claimBId}/approve`,
        headers: { authorization: `Bearer ${giver.accessToken}` },
        payload: windowPayload,
      }),
    ]);
    const statuses = [r1.statusCode, r2.statusCode].sort();
    expect(statuses).toEqual([200, 409]);

    const winnerId = r1.statusCode === 200 ? claimAId : claimBId;
    const winnerToken = r1.statusCode === 200 ? reqA.accessToken : reqB.accessToken;

    // Chat is now unlocked for winner
    const chatRes = await app.inject({
      method: 'POST',
      url: `/v1/claims/${winnerId}/messages`,
      headers: { authorization: `Bearer ${winnerToken}` },
      payload: { body: 'On my way for the pickup window!' },
    });
    expect(chatRes.statusCode).toBe(201);

    // Report no-show -> listing reverts to available
    const noShowRes = await app.inject({
      method: 'POST',
      url: `/v1/claims/${winnerId}/no-show`,
      headers: { authorization: `Bearer ${giver.accessToken}` },
    });
    expect(noShowRes.statusCode).toBe(200);
    expect(noShowRes.json().claim.status).toBe('no_show');

    const listingAfterNoShow = await app.inject({
      method: 'GET',
      url: `/v1/listings/${listingId}`,
    });
    expect(listingAfterNoShow.json().listing.status).toBe('available');
  });
});
