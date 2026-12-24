import { z } from 'zod';
import { INVARIANTS, ItemConditionSchema, ListingCategorySchema } from '../enums.js';

export const PresignUploadRequestSchema = z
  .object({
    contentType: z.literal(INVARIANTS.ALLOWED_IMAGE_MIME),
    contentLength: z.number().int().min(1024).max(INVARIANTS.MAX_UPLOAD_BYTES),
    filename: z.string().min(1).max(120).optional(),
  })
  .strict();
export type PresignUploadRequest = z.infer<typeof PresignUploadRequestSchema>;

export const PresignUploadResponseSchema = z.object({
  uploadUrl: z.string().url(),
  publicUrl: z.string().url(),
  objectKey: z.string(),
  expiresInSeconds: z.number().int().positive(),
  requiredHeaders: z.record(z.string()),
});
export type PresignUploadResponse = z.infer<typeof PresignUploadResponseSchema>;

export const ModerateImageRequestSchema = z
  .object({
    imageUrl: z.string().url(),
    draftTitle: z.string().max(100).optional(),
    draftDescription: z.string().max(1500).optional(),
  })
  .strict();
export type ModerateImageRequest = z.infer<typeof ModerateImageRequestSchema>;

export const ModerationResultSchema = z.object({
  allowed: z.boolean(),
  rejectionReason: z.string().nullable(),
  suggestedTitle: z.string(),
  suggestedCategory: ListingCategorySchema,
  suggestedCondition: ItemConditionSchema,
  tags: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  provider: z.enum(['gemini-vision', 'mock']),
});
export type ModerationResult = z.infer<typeof ModerationResultSchema>;
