/**
 * Response DTO Scrubber — guarantees private fields like home_location, phone_hash,
 * and phone_encrypted can NEVER leak in any serialized API payload.
 */
const FORBIDDEN_KEYS = new Set([
  'home_location',
  'homeLocation',
  'home_h3_res7',
  'homeH3Res7',
  'phone_hash',
  'phoneHash',
  'phone_encrypted',
  'phoneEncrypted',
  'refresh_token_hash',
  'refreshTokenHash',
  'exactLocation',
  'exact_location',
]);

export function scrubSensitiveFields<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubSensitiveFields(item)) as unknown as T;
  }

  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      continue;
    }
    cleaned[key] = scrubSensitiveFields(val);
  }
  return cleaned as T;
}
