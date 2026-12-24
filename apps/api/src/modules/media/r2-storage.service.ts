import crypto from 'node:crypto';
import {
  INVARIANTS,
  type PresignUploadRequest,
  type PresignUploadResponse,
} from '@pass-it-on/shared';
import type { AppConfig } from '../../core/config.js';

export class MediaError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class R2StorageService {
  private readonly signingSecret: string;

  constructor(private readonly config: AppConfig) {
    this.signingSecret = process.env.R2_SECRET_ACCESS_KEY || 'pass-it-on-local-r2-secret';
  }

  /**
   * Generates a time-limited, MIME- and size-restricted presigned PUT URL for Cloudflare R2 / MinIO.
   */
  public createPresignedUpload(userId: string, input: PresignUploadRequest): PresignUploadResponse {
    if (input.contentType !== INVARIANTS.ALLOWED_IMAGE_MIME) {
      throw new MediaError(400, 'unsupported_media_type', 'Only image/webp uploads are allowed');
    }
    if (input.contentLength > INVARIANTS.MAX_UPLOAD_BYTES) {
      throw new MediaError(413, 'payload_too_large', 'Image exceeds 5 MB maximum size');
    }

    const objectKey = `listings/${userId}/${crypto.randomUUID()}.webp`;
    const expiresInSeconds = 300;
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;

    const signature = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${objectKey}:${input.contentType}:${input.contentLength}:${expiresAt}`)
      .digest('hex');

    const baseEndpoint = (
      this.config.s3Endpoint || `https://${this.config.s3Bucket}.r2.cloudflarestorage.com`
    ).replace(/\/$/, '');

    const uploadUrl = `${baseEndpoint}/${this.config.s3Bucket}/${objectKey}?X-Amz-Expires=${expiresInSeconds}&X-Amz-Signature=${signature}`;
    const publicUrl = `${this.config.cdnBaseUrl.replace(/\/$/, '')}/${objectKey}`;

    return {
      uploadUrl,
      publicUrl,
      objectKey,
      expiresInSeconds,
      requiredHeaders: {
        'Content-Type': INVARIANTS.ALLOWED_IMAGE_MIME,
        'Content-Length': String(input.contentLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    };
  }
}
