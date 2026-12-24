import { afterEach, describe, expect, it } from 'vitest';
import { haversineDistanceMeters } from '@pass-it-on/shared';
import { buildApp } from '../../app.js';

describe('@listings-feed: jittered creation, radius feed, cursor pagination & zero-price guard', () => {
  let closeFn: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeFn) {
      await closeFn();
      closeFn = null;
    }
  });

  it('jitters coordinates 300-500m, serves cursor-paginated feed, and rejects pricing fields', async () => {
    const { app } = await buildApp({ nodeEnv: 'test', storageMode: 'memory' });
    closeFn = () => app.close();

    // Authenticate giver
    await app.inject({
      method: 'POST',
      url: '/v1/auth/otp/request',
      payload: { phone: '+14155550201' },
    });
    const authRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/otp/verify',
      payload: {
        phone: '+14155550201',
        code: '123456',
        displayName: 'Alex Giver',
        deviceFingerprint: 'device-giver-001',
      },
    });
    const { accessToken } = authRes.json();

    // Reject pricing field (zero-price invariant)
    const priceReject = await app.inject({
      method: 'POST',
      url: '/v1/listings',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        title: 'Lamp',
        description: 'Warm bedside lamp',
        category: 'household',
        condition: 'good',
        photoUrls: ['https://cdn.passiton.local/lamp.webp'],
        exactLocation: { lat: 40.6712, lng: -73.9818 },
        price: 15,
      },
    });
    expect(priceReject.statusCode).toBe(400);

    // Create 3 valid listings
    const realOrigin = { lat: 40.6712, lng: -73.9818 };
    for (let i = 1; i <= 3; i++) {
      const createRes = await app.inject({
        method: 'POST',
        url: '/v1/listings',
        headers: { authorization: `Bearer ${accessToken}` },
        payload: {
          title: `Free Item #${i}`,
          description: `Passing along free neighborhood item #${i}`,
          category: 'furniture',
          condition: 'good',
          photoUrls: [`https://cdn.passiton.local/item-${i}.webp`],
          exactLocation: realOrigin,
          neighborhoodLabel: 'Park Slope',
        },
      });
      expect(createRes.statusCode).toBe(201);
      const { listing } = createRes.json();
      const dist = haversineDistanceMeters(realOrigin, listing.approxLocation);
      expect(dist).toBeGreaterThanOrEqual(299);
      expect(dist).toBeLessThanOrEqual(501);
      expect(listing.h3Res7).toMatch(/^87/);
    }

    // Cursor-paginated feed
    const page1 = await app.inject({
      method: 'GET',
      url: '/v1/listings/feed?lat=40.6712&lng=-73.9818&radiusMeters=5000&category=furniture&limit=2',
    });
    expect(page1.statusCode).toBe(200);
    const body1 = page1.json();
    expect(body1.items).toHaveLength(2);
    expect(body1.nextCursor).toBeTruthy();
    expect(body1.items[0].distanceBadge).toMatch(/^~\d+(m|km|\.\dkm) away$/);

    const page2 = await app.inject({
      method: 'GET',
      url: `/v1/listings/feed?lat=40.6712&lng=-73.9818&radiusMeters=5000&category=furniture&limit=2&cursor=${body1.nextCursor}`,
    });
    expect(page2.statusCode).toBe(200);
    expect(page2.json().items).toHaveLength(1);
    expect(page2.json().nextCursor).toBeNull();
  });
});
