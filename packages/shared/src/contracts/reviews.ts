import { z } from 'zod';
import { ReportReasonSchema, ReportStatusSchema } from '../enums.js';

export const CreateReviewSchema = z
  .object({
    claimId: z.string().uuid(),
    wasPunctual: z.boolean(),
    wasAsDescribed: z.boolean(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().max(400).optional(),
  })
  .strict();
export type CreateReviewInput = z.infer<typeof CreateReviewSchema>;

export const ReviewDtoSchema = z.object({
  id: z.string().uuid(),
  claimId: z.string().uuid(),
  reviewerId: z.string().uuid(),
  revieweeId: z.string().uuid(),
  wasPunctual: z.boolean(),
  wasAsDescribed: z.boolean(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type ReviewDto = z.infer<typeof ReviewDtoSchema>;

export const CreateReportSchema = z
  .object({
    listingId: z.string().uuid(),
    reason: ReportReasonSchema,
    details: z.string().max(500).optional(),
  })
  .strict();
export type CreateReportInput = z.infer<typeof CreateReportSchema>;

export const ReportResponseSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  reason: ReportReasonSchema,
  status: ReportStatusSchema,
  listingAutoHidden: z.boolean(),
  createdAt: z.string().datetime(),
});
export type ReportResponse = z.infer<typeof ReportResponseSchema>;
