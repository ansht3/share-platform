import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';

async function authUser(
  app: Awaited<ReturnType<typeof buildApp>>['app'],
  phone: string,
  name: string,
) {
  await app.inject({ method: 'POST', url: '/v1/auth/otp/request', payload: { phone } });
  const res = await app.inject({
    method: 'POST',
    url: '/v1/auth/otp/verify',
    payload: { phone, code: '123456', displayName: name, deviceFingerprint: `fp-${phone}` },
  });
  return res.json() as { accessToken: string };
}

describe('@media-ai: R2 WebP presign, Gemini Vision moderation & report auto-hide', () => {
  let closeFn: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeFn) {
      await closeFn();
      closeFn = null;
    }
  });

  it('enforces WebP presign limits, blocks prohibited/priced items, and auto-hides after 3 unique reports', async () => {
    const { app } = await buildApp({ nodeEnv: 'test', storageMode: 'memory' });
    closeFn = () => app.close();

    const u1 = await authUser(app, '+14155550401', 'Reporter 1');
    const u2 = await authUser(app, '+14155550402', 'Reporter 2');
    const u3 = await authUser(app, '+14155550403', 'Reporter 3');

    // Reject non-WebP MIME
    const badMime = await app.inject({
      method: 'POST',
      url: '/v1/media/presign',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: { contentType: 'image/png', contentLength: 20480 },
    });
    expect(badMime.statusCode).toBe(400);

    // Valid WebP presign
    const presign = await app.inject({
      method: 'POST',
      url: '/v1/media/presign',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: { contentType: 'image/webp', contentLength: 120_000 },
    });
    expect(presign.statusCode).toBe(200);
    expect(presign.json().publicUrl).toMatch(/\.webp$/);

    // Moderation blocks monetary sale attempt
    const blocked = await app.inject({
      method: 'POST',
      url: '/v1/moderation/analyze',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: {
        imageUrl: presign.json().publicUrl,
        draftTitle: 'Bike for sale $50 OBO',
      },
    });
    expect(blocked.statusCode).toBe(200);
    expect(blocked.json().moderation.allowed).toBe(false);

    // Moderation auto-tags valid free item
    const allowed = await app.inject({
      method: 'POST',
      url: '/v1/moderation/analyze',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: {
        imageUrl: presign.json().publicUrl,
        draftTitle: 'Cast iron skillet',
      },
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json().moderation.allowed).toBe(true);
    expect(allowed.json().moderation.suggestedCategory).toBe('kitchen');

    // Create listing and submit 3 unique reports -> auto-hidden
    const listingRes = await app.inject({
      method: 'POST',
      url: '/v1/listings',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: {
        title: 'Questionable Listing',
        description: 'Testing community report threshold',
        category: 'other',
        condition: 'fair',
        photoUrls: [presign.json().publicUrl],
        exactLocation: { lat: 40.6712, lng: -73.9818 },
      },
    });
    const listingId = listingRes.json().listing.id as string;

    const r1 = await app.inject({
      method: 'POST',
      url: '/v1/reports',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: { listingId, reason: 'spam' },
    });
    expect(r1.json().report.listingAutoHidden).toBe(false);

    // Duplicate report by same user rejected
    const dup = await app.inject({
      method: 'POST',
      url: '/v1/reports',
      headers: { authorization: `Bearer ${u1.accessToken}` },
      payload: { listingId, reason: 'spam' },
    });
    expect(dup.statusCode).toBe(409);

    await app.inject({
      method: 'POST',
      url: '/v1/reports',
      headers: { authorization: `Bearer ${u2.accessToken}` },
      payload: { listingId, reason: 'spam' },
    });
    const r3 = await app.inject({
      method: 'POST',
      url: '/v1/reports',
      headers: { authorization: `Bearer ${u3.accessToken}` },
      payload: { listingId, reason: 'prohibited_item' },
    });
    expect(r3.json().report.listingAutoHidden).toBe(true);

    const hiddenCheck = await app.inject({ method: 'GET', url: `/v1/listings/${listingId}` });
    expect(hiddenCheck.statusCode).toBe(404);
  });
});
