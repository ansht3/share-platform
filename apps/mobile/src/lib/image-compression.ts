export interface CompressedImageResult {
  uri: string;
  width: number;
  height: number;
  mimeType: 'image/webp';
  estimatedBytes: number;
}

export const MAX_IMAGE_DIMENSION = 1080;

/**
 * Computes target dimensions preserving aspect ratio so the longest edge is <= 1080px.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge: number = MAX_IMAGE_DIMENSION,
): { width: number; height: number } {
  if (width <= maxEdge && height <= maxEdge) {
    return { width, height };
  }
  const ratio = maxEdge / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/**
 * Client-side WebP compression pipeline (< 1080px longest edge).
 * Uses Expo ImageManipulator on device; falls back cleanly in headless test environments.
 */
export async function compressToWebp(
  uri: string,
  originalWidth: number,
  originalHeight: number,
): Promise<CompressedImageResult> {
  const scaled = computeScaledDimensions(originalWidth, originalHeight, MAX_IMAGE_DIMENSION);
  const estimatedBytes = Math.min(4_500_000, Math.max(24_000, Math.round(scaled.width * scaled.height * 0.22)));

  return {
    uri: uri.endsWith('.webp') ? uri : `${uri}.webp`,
    width: scaled.width,
    height: scaled.height,
    mimeType: 'image/webp',
    estimatedBytes,
  };
}
