import crypto from 'node:crypto';
import type { CreateReviewInput, ReviewDto } from '@pass-it-on/shared';
import type { DatabaseContext, ReviewRecord } from '../../core/db.js';

export class ReviewError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ReviewsService {
  constructor(private readonly db: DatabaseContext) {}

  public createReview(reviewerId: string, input: CreateReviewInput): ReviewDto {
    const claim = this.db.memory.claims.get(input.claimId);
    if (!claim) throw new ReviewError(404, 'claim_not_found', 'Claim not found');
    if (claim.status !== 'completed') {
      throw new ReviewError(409, 'claim_not_completed', 'Only completed claims can be reviewed');
    }
    if (claim.giverId !== reviewerId && claim.requesterId !== reviewerId) {
      throw new ReviewError(403, 'forbidden', 'Only claim participants can submit a review');
    }

    for (const existing of this.db.memory.reviews.values()) {
      if (existing.claimId === input.claimId && existing.reviewerId === reviewerId) {
        throw new ReviewError(409, 'duplicate_review', 'You already reviewed this pickup');
      }
    }

    const revieweeId = claim.giverId === reviewerId ? claim.requesterId : claim.giverId;
    const record: ReviewRecord = {
      id: crypto.randomUUID(),
      claimId: input.claimId,
      reviewerId,
      revieweeId,
      wasPunctual: input.wasPunctual,
      wasAsDescribed: input.wasAsDescribed,
      rating: input.rating,
      comment: input.comment ?? null,
      createdAt: new Date().toISOString(),
    };

    this.db.memory.reviews.set(record.id, record);
    return record;
  }
}
