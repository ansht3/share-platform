import { z } from 'zod';
import { ClaimStatusSchema } from '../enums.js';

export const CreateClaimSchema = z
  .object({
    note: z.string().min(3).max(300),
  })
  .strict();
export type CreateClaimInput = z.infer<typeof CreateClaimSchema>;

export const ApproveClaimSchema = z
  .object({
    pickupWindowStart: z.string().datetime(),
    pickupWindowEnd: z.string().datetime(),
  })
  .strict()
  .refine(
    (data) => new Date(data.pickupWindowEnd).getTime() > new Date(data.pickupWindowStart).getTime(),
    { message: 'pickupWindowEnd must be after pickupWindowStart' },
  );
export type ApproveClaimInput = z.infer<typeof ApproveClaimSchema>;

export const ClaimDtoSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  requesterId: z.string().uuid(),
  giverId: z.string().uuid(),
  status: ClaimStatusSchema,
  note: z.string(),
  pickupWindowStart: z.string().datetime().nullable(),
  pickupWindowEnd: z.string().datetime().nullable(),
  approvedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  noShowReportedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type ClaimDto = z.infer<typeof ClaimDtoSchema>;
