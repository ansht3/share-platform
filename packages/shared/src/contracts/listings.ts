import { z } from 'zod';
import { ItemConditionSchema, ListingCategorySchema, ListingStatusSchema } from '../enums.js';
import { PublicUserSchema } from './auth.js';

/**
 * Create Listing Request — strictly rejects any pricing/payment fields via `.strict()`.
 */
export const CreateListingSchema = z
  .object({
    title: z.string().min(3).max(100),
    description: z.string().min(5).max(1500),
    category: ListingCategorySchema,
    condition: ItemConditionSchema,
    photoUrls: z.array(z.string().url()).min(1).max(6),
    pickupNotes: z.string().max(300).optional(),
    exactLocation: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .strict(),
    neighborhoodLabel: z.string().min(2).max(80).optional(),
    aiTags: z.array(z.string().max(32)).max(10).optional(),
  })
  .strict();
export type CreateListingInput = z.infer<typeof CreateListingSchema>;

export const UpdateListingSchema = z
  .object({
    title: z.string().min(3).max(100).optional(),
    description: z.string().min(5).max(1500).optional(),
    category: ListingCategorySchema.optional(),
    condition: ItemConditionSchema.optional(),
    pickupNotes: z.string().max(300).optional(),
  })
  .strict();
export type UpdateListingInput = z.infer<typeof UpdateListingSchema>;

export const FeedQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusMeters: z.coerce.number().min(500).max(25000).default(5000),
  category: ListingCategorySchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type FeedQuery = z.infer<typeof FeedQuerySchema>;

export const PublicListingSchema = z.object({
  id: z.string().uuid(),
  giverId: z.string().uuid(),
  giver: PublicUserSchema.pick({
    id: true,
    displayName: true,
    avatarUrl: true,
    neighborhoodLabel: true,
    itemsGivenCount: true,
    reliabilityScore: true,
  }).optional(),
  title: z.string(),
  description: z.string(),
  category: ListingCategorySchema,
  condition: ItemConditionSchema,
  status: ListingStatusSchema,
  photoUrls: z.array(z.string().url()),
  pickupNotes: z.string().nullable(),
  approxLocation: z.object({
    lat: z.number(),
    lng: z.number(),
  }),
  h3Res7: z.string(),
  neighborhoodLabel: z.string().nullable(),
  distanceBadge: z.string().optional(),
  aiTags: z.array(z.string()),
  approvedClaimId: z.string().uuid().nullable(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type PublicListing = z.infer<typeof PublicListingSchema>;

export const FeedResponseSchema = z.object({
  items: z.array(PublicListingSchema),
  nextCursor: z.string().nullable(),
});
export type FeedResponse = z.infer<typeof FeedResponseSchema>;
