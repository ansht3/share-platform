import { describe, expect, it } from 'vitest';
import { compressToWebp, computeScaledDimensions } from './image-compression';

describe('@mobile-ui: client-side WebP compression pipeline', () => {
  it('scales large photos to <= 1080px longest edge preserving aspect ratio', () => {
    const scaled = computeScaledDimensions(4000, 3000);
    expect(scaled.width).toBe(1080);
    expect(scaled.height).toBe(810);
  });

  it('produces image/webp output under 5 MB', async () => {
    const result = await compressToWebp('file:///photo.jpg', 3000, 2000);
    expect(result.mimeType).toBe('image/webp');
    expect(result.width).toBeLessThanOrEqual(1080);
    expect(result.estimatedBytes).toBeLessThanOrEqual(5 * 1024 * 1024);
  });
});
