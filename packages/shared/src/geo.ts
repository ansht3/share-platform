import { latLngToCell, gridDisk } from 'h3-js';
import { INVARIANTS } from './enums.js';

const EARTH_RADIUS_METERS = 6_371_000;

export interface Coordinates {
  lat: number;
  lng: number;
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Haversine great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Displaces a coordinate by a random distance in [minMeters, maxMeters] (default 300m-500m)
 * along a random bearing so public feeds never expose a giver's real address.
 */
export function jitterCoordinates(
  origin: Coordinates,
  minMeters: number = INVARIANTS.JITTER_MIN_METERS,
  maxMeters: number = INVARIANTS.JITTER_MAX_METERS,
  rng: () => number = Math.random,
): Coordinates {
  if (minMeters < 0 || maxMeters < minMeters) {
    throw new RangeError('Invalid jitter range');
  }

  const distance = minMeters + rng() * (maxMeters - minMeters);
  const bearing = rng() * 2 * Math.PI;
  const angularDistance = distance / EARTH_RADIUS_METERS;

  const lat1 = toRadians(origin.lat);
  const lng1 = toRadians(origin.lng);

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinAng = Math.sin(angularDistance);
  const cosAng = Math.cos(angularDistance);

  const lat2 = Math.asin(sinLat1 * cosAng + cosLat1 * sinAng * Math.cos(bearing));
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * sinAng * cosLat1,
      cosAng - sinLat1 * Math.sin(lat2),
    );

  return {
    lat: Number(toDegrees(lat2).toFixed(6)),
    lng: Number((((toDegrees(lng2) + 540) % 360) - 180).toFixed(6)),
  };
}

/**
 * Returns the H3 Resolution 7 cell (~1.22 km edge length) for neighborhood clustering.
 */
export function getH3Res7Cell(lat: number, lng: number): string {
  return latLngToCell(lat, lng, INVARIANTS.H3_RESOLUTION);
}

/**
 * Returns the set of H3 Resolution 7 cells covering a search radius around (lat, lng).
 */
export function getH3SearchCells(lat: number, lng: number, radiusMeters: number): string[] {
  const center = getH3Res7Cell(lat, lng);
  // H3 res 7 average hex center-to-center spacing is ~2.1 km
  const k = Math.max(1, Math.min(10, Math.ceil(radiusMeters / 2000) + 1));
  return gridDisk(center, k);
}

/**
 * Formats a privacy-preserving rounded distance badge for the mobile UI.
 * Never reveals exact distance (e.g., "~400m away", "~1.2km away").
 */
export function formatRoundedDistanceBadge(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    const rounded = Math.max(300, Math.round(distanceMeters / 100) * 100);
    return `~${rounded}m away`;
  }
  const km = Math.round((distanceMeters / 1000) * 10) / 10;
  return `~${km.toFixed(1)}km away`;
}
