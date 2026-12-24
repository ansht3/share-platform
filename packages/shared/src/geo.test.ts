import { describe, expect, it } from 'vitest';
import {
  formatRoundedDistanceBadge,
  getH3Res7Cell,
  getH3SearchCells,
  haversineDistanceMeters,
  jitterCoordinates,
} from './geo.js';
import { CreateListingSchema } from './contracts/listings.js';

describe('geo privacy & H3 utilities', () => {
  it('always jitters coordinates between 300m and 500m from origin', () => {
    const origin = { lat: 40.6712, lng: -73.9818 };
    for (let i = 0; i < 100; i++) {
      const jittered = jitterCoordinates(origin);
      const dist = haversineDistanceMeters(origin, jittered);
      expect(dist).toBeGreaterThanOrEqual(299.5);
      expect(dist).toBeLessThanOrEqual(500.5);
    }
  });

  it('computes H3 resolution 7 cell and search disk', () => {
    const cell = getH3Res7Cell(40.6712, -73.9818);
    expect(cell).toMatch(/^87/);
    const cells = getH3SearchCells(40.6712, -73.9818, 3000);
    expect(cells).toContain(cell);
    expect(cells.length).toBeGreaterThan(7);
  });

  it('formats privacy-preserving rounded distance badges', () => {
    expect(formatRoundedDistanceBadge(120)).toBe('~300m away');
    expect(formatRoundedDistanceBadge(430)).toBe('~400m away');
    expect(formatRoundedDistanceBadge(1460)).toBe('~1.5km away');
  });

  it('enforces zero-pricing invariant by rejecting price fields on CreateListingSchema', () => {
    const parsed = CreateListingSchema.safeParse({
      title: 'Free Chair',
      description: 'Wooden dining chair in good condition',
      category: 'furniture',
      condition: 'good',
      photoUrls: ['https://cdn.passiton.local/chair.webp'],
      exactLocation: { lat: 40.6712, lng: -73.9818 },
      price: 25,
    });
    expect(parsed.success).toBe(false);
  });
});
