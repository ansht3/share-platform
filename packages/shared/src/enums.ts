import { z } from 'zod';

export const UserRoleSchema = z.enum(['member', 'moderator', 'admin']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const ListingCategorySchema = z.enum([
  'furniture',
  'electronics',
  'kitchen',
  'clothing',
  'books',
  'kids_baby',
  'sports_outdoors',
  'garden_tools',
  'household',
  'other',
]);
export type ListingCategory = z.infer<typeof ListingCategorySchema>;

export const ItemConditionSchema = z.enum([
  'new_unopened',
  'like_new',
  'good',
  'fair',
  'for_parts',
]);
export type ItemCondition = z.infer<typeof ItemConditionSchema>;

export const ListingStatusSchema = z.enum([
  'available',
  'claimed',
  'completed',
  'expired',
  'cancelled',
  'hidden',
]);
export type ListingStatus = z.infer<typeof ListingStatusSchema>;

export const ClaimStatusSchema = z.enum([
  'pending',
  'approved',
  'declined',
  'withdrawn',
  'completed',
  'no_show',
  'expired',
]);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const ReportReasonSchema = z.enum([
  'prohibited_item',
  'pricing_or_sale_attempt',
  'spam',
  'harassment',
  'unsafe_pickup',
  'inaccurate_listing',
  'other',
]);
export type ReportReason = z.infer<typeof ReportReasonSchema>;

export const ReportStatusSchema = z.enum(['open', 'auto_hidden', 'resolved', 'dismissed']);
export type ReportStatus = z.infer<typeof ReportStatusSchema>;

/**
 * Core Product Invariant Constants
 */
export const INVARIANTS = {
  JITTER_MIN_METERS: 300,
  JITTER_MAX_METERS: 500,
  H3_RESOLUTION: 7,
  NEW_ACCOUNT_MAX_PENDING_CLAIMS: 5,
  STALE_LISTING_TTL_DAYS: 14,
  AUTO_HIDE_UNIQUE_REPORT_THRESHOLD: 3,
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
  ALLOWED_IMAGE_MIME: 'image/webp' as const,
} as const;
