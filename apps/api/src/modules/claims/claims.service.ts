import crypto from 'node:crypto';
import {
  INVARIANTS,
  type ApproveClaimInput,
  type ClaimDto,
  type CreateClaimInput,
} from '@pass-it-on/shared';
import type { ClaimRecord, DatabaseContext, UserRecord } from '../../core/db.js';
import type { ListingsService } from '../listings/listings.service.js';
import type { PushNotificationQueue } from '../notifications/push-queue.js';

export class ClaimError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function toClaimDto(record: ClaimRecord): ClaimDto {
  return {
    id: record.id,
    listingId: record.listingId,
    requesterId: record.requesterId,
    giverId: record.giverId,
    status: record.status,
    note: record.note,
    pickupWindowStart: record.pickupWindowStart,
    pickupWindowEnd: record.pickupWindowEnd,
    approvedAt: record.approvedAt,
    completedAt: record.completedAt,
    noShowReportedAt: record.noShowReportedAt,
    createdAt: record.createdAt,
  };
}

function recalculateReliability(user: UserRecord): void {
  const totalInteractions = user.itemsGivenCount + user.itemsReceivedCount + user.noShowCount;
  if (totalInteractions === 0) {
    user.reliabilityScore = 100;
    return;
  }
  const positive = user.itemsGivenCount + user.itemsReceivedCount;
  const raw = (positive / totalInteractions) * 100;
  user.reliabilityScore = Number(Math.max(0, Math.min(100, raw)).toFixed(2));
}

export class ClaimsService {
  constructor(
    private readonly db: DatabaseContext,
    private readonly listingsService: ListingsService,
    private readonly pushQueue: PushNotificationQueue,
  ) {}

  public async createClaim(
    listingId: string,
    requesterId: string,
    input: CreateClaimInput,
  ): Promise<ClaimDto> {
    const listing = this.db.memory.listings.get(listingId);
    if (!listing || listing.status === 'hidden') {
      throw new ClaimError(404, 'listing_not_found', 'Listing not found');
    }
    if (listing.status !== 'available') {
      throw new ClaimError(409, 'listing_unavailable', 'Listing is no longer available');
    }
    if (listing.giverId === requesterId) {
      throw new ClaimError(400, 'self_claim_forbidden', 'You cannot claim your own listing');
    }

    // Cap new accounts at 5 active pending claims
    const requester = this.db.memory.users.get(requesterId);
    let activePending = 0;
    for (const c of this.db.memory.claims.values()) {
      if (c.listingId === listingId && c.requesterId === requesterId && (c.status === 'pending' || c.status === 'approved')) {
        throw new ClaimError(409, 'duplicate_claim', 'You already have an active claim on this listing');
      }
      if (c.requesterId === requesterId && c.status === 'pending') {
        activePending++;
      }
    }

    const isNewAccount = !requester || requester.itemsReceivedCount === 0;
    if (isNewAccount && activePending >= INVARIANTS.NEW_ACCOUNT_MAX_PENDING_CLAIMS) {
      throw new ClaimError(
        429,
        'pending_claim_cap_reached',
        `New accounts are limited to ${INVARIANTS.NEW_ACCOUNT_MAX_PENDING_CLAIMS} active pending claims`,
      );
    }

    const nowIso = new Date().toISOString();
    const record: ClaimRecord = {
      id: crypto.randomUUID(),
      listingId,
      requesterId,
      giverId: listing.giverId,
      status: 'pending',
      note: input.note,
      pickupWindowStart: null,
      pickupWindowEnd: null,
      approvedAt: null,
      completedAt: null,
      noShowReportedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.db.memory.claims.set(record.id, record);
    this.pushQueue.enqueue({
      recipientUserId: listing.giverId,
      type: 'claim_received',
      title: 'New neighbor request!',
      body: `Someone requested "${listing.title}"`,
      data: { listingId, claimId: record.id },
    });

    return toClaimDto(record);
  }

  /**
   * Atomic claim approval guarded by per-listing row lock (mirrors SELECT ... FOR UPDATE).
   * Guarantees concurrent approvals succeed for at most ONE requester and return 409 Conflict for all others.
   */
  public async approveClaim(
    claimId: string,
    giverId: string,
    input: ApproveClaimInput,
  ): Promise<ClaimDto> {
    const initialClaim = this.db.memory.claims.get(claimId);
    if (!initialClaim) {
      throw new ClaimError(404, 'claim_not_found', 'Claim not found');
    }

    return this.db.memory.withRowLock(`listing:${initialClaim.listingId}`, async () => {
      const claim = this.db.memory.claims.get(claimId);
      if (!claim) {
        throw new ClaimError(404, 'claim_not_found', 'Claim not found');
      }
      if (claim.giverId !== giverId) {
        throw new ClaimError(403, 'forbidden', 'Only the giver can approve claims');
      }

      const listing = this.db.memory.listings.get(claim.listingId);
      if (!listing) {
        throw new ClaimError(404, 'listing_not_found', 'Listing not found');
      }

      if (listing.status !== 'available' || listing.approvedClaimId !== null) {
        throw new ClaimError(
          409,
          'listing_already_claimed',
          'Listing already has an approved claim',
        );
      }

      if (claim.status !== 'pending') {
        throw new ClaimError(409, 'claim_not_pending', 'Claim is no longer pending');
      }

      const nowIso = new Date().toISOString();
      claim.status = 'approved';
      claim.pickupWindowStart = input.pickupWindowStart;
      claim.pickupWindowEnd = input.pickupWindowEnd;
      claim.approvedAt = nowIso;
      claim.updatedAt = nowIso;

      listing.status = 'claimed';
      listing.approvedClaimId = claim.id;
      listing.updatedAt = nowIso;

      // Decline competing pending claims cleanly
      for (const other of this.db.memory.claims.values()) {
        if (other.listingId === listing.id && other.id !== claim.id && other.status === 'pending') {
          other.status = 'declined';
          other.updatedAt = nowIso;
          this.pushQueue.enqueue({
            recipientUserId: other.requesterId,
            type: 'claim_declined',
            title: 'Item claimed by another neighbor',
            body: `"${listing.title}" was passed on to another neighbor.`,
            data: { listingId: listing.id, claimId: other.id },
          });
        }
      }

      await this.listingsService.invalidateCellCache(listing.h3Res7);

      this.pushQueue.enqueue({
        recipientUserId: claim.requesterId,
        type: 'claim_approved',
        title: 'Pickup approved!',
        body: `Your request for "${listing.title}" was approved. Chat is now unlocked.`,
        data: { listingId: listing.id, claimId: claim.id },
      });

      return toClaimDto(claim);
    });
  }

  public async declineClaim(claimId: string, giverId: string): Promise<ClaimDto> {
    const claim = this.db.memory.claims.get(claimId);
    if (!claim) throw new ClaimError(404, 'claim_not_found', 'Claim not found');
    if (claim.giverId !== giverId) {
      throw new ClaimError(403, 'forbidden', 'Only the giver can decline claims');
    }
    if (claim.status !== 'pending') {
      throw new ClaimError(409, 'invalid_state', 'Only pending claims can be declined');
    }

    claim.status = 'declined';
    claim.updatedAt = new Date().toISOString();
    return toClaimDto(claim);
  }

  public async withdrawClaim(claimId: string, requesterId: string): Promise<ClaimDto> {
    const claim = this.db.memory.claims.get(claimId);
    if (!claim) throw new ClaimError(404, 'claim_not_found', 'Claim not found');
    if (claim.requesterId !== requesterId) {
      throw new ClaimError(403, 'forbidden', 'Only the requester can withdraw this claim');
    }
    if (claim.status !== 'pending') {
      throw new ClaimError(409, 'invalid_state', 'Only pending claims can be withdrawn');
    }

    claim.status = 'withdrawn';
    claim.updatedAt = new Date().toISOString();
    return toClaimDto(claim);
  }

  /**
   * Anti-flaking loop: Mark approved pickup as completed -> increments counters & reliability.
   */
  public async completeClaim(claimId: string, giverId: string): Promise<ClaimDto> {
    const initial = this.db.memory.claims.get(claimId);
    if (!initial) throw new ClaimError(404, 'claim_not_found', 'Claim not found');

    return this.db.memory.withRowLock(`listing:${initial.listingId}`, async () => {
      const claim = this.db.memory.claims.get(claimId)!;
      if (claim.giverId !== giverId) {
        throw new ClaimError(403, 'forbidden', 'Only the giver can mark pickup completed');
      }
      if (claim.status !== 'approved') {
        throw new ClaimError(409, 'invalid_state', 'Only approved claims can be completed');
      }

      const listing = this.db.memory.listings.get(claim.listingId)!;
      const nowIso = new Date().toISOString();

      claim.status = 'completed';
      claim.completedAt = nowIso;
      claim.updatedAt = nowIso;

      listing.status = 'completed';
      listing.updatedAt = nowIso;

      const giver = this.db.memory.users.get(claim.giverId);
      const requester = this.db.memory.users.get(claim.requesterId);
      if (giver) {
        giver.itemsGivenCount += 1;
        recalculateReliability(giver);
        giver.updatedAt = nowIso;
      }
      if (requester) {
        requester.itemsReceivedCount += 1;
        recalculateReliability(requester);
        requester.updatedAt = nowIso;
      }

      this.pushQueue.enqueue({
        recipientUserId: claim.requesterId,
        type: 'pickup_completed',
        title: 'Item passed on!',
        body: `"${listing.title}" was marked as given. Leave a quick review!`,
        data: { listingId: listing.id, claimId: claim.id },
      });

      return toClaimDto(claim);
    });
  }

  /**
   * Anti-flaking loop: Report No-Show -> reverts listing to `available` and records a strike on requester.
   */
  public async reportNoShow(claimId: string, giverId: string): Promise<ClaimDto> {
    const initial = this.db.memory.claims.get(claimId);
    if (!initial) throw new ClaimError(404, 'claim_not_found', 'Claim not found');

    return this.db.memory.withRowLock(`listing:${initial.listingId}`, async () => {
      const claim = this.db.memory.claims.get(claimId)!;
      if (claim.giverId !== giverId) {
        throw new ClaimError(403, 'forbidden', 'Only the giver can report a no-show');
      }
      if (claim.status !== 'approved') {
        throw new ClaimError(409, 'invalid_state', 'Only approved claims can be marked no-show');
      }

      const listing = this.db.memory.listings.get(claim.listingId)!;
      const nowIso = new Date().toISOString();

      claim.status = 'no_show';
      claim.noShowReportedAt = nowIso;
      claim.updatedAt = nowIso;

      // Revert listing back to available so another neighbor can claim it
      listing.status = 'available';
      listing.approvedClaimId = null;
      listing.updatedAt = nowIso;

      const requester = this.db.memory.users.get(claim.requesterId);
      if (requester) {
        requester.noShowCount += 1;
        recalculateReliability(requester);
        requester.updatedAt = nowIso;
      }

      this.db.memory.auditLogs.push({
        id: crypto.randomUUID(),
        actorId: giverId,
        action: 'claim.no_show_reported',
        entityType: 'claim',
        entityId: claim.id,
        metadata: { listingId: listing.id, requesterId: claim.requesterId },
        createdAt: nowIso,
      });

      await this.listingsService.invalidateCellCache(listing.h3Res7);

      this.pushQueue.enqueue({
        recipientUserId: claim.requesterId,
        type: 'no_show_reported',
        title: 'Pickup marked as no-show',
        body: `Your pickup window for "${listing.title}" was marked as no-show.`,
        data: { listingId: listing.id, claimId: claim.id },
      });

      return toClaimDto(claim);
    });
  }

  public listClaimsForListing(listingId: string, giverId: string): ClaimDto[] {
    const listing = this.db.memory.listings.get(listingId);
    if (!listing) throw new ClaimError(404, 'listing_not_found', 'Listing not found');
    if (listing.giverId !== giverId) {
      throw new ClaimError(403, 'forbidden', 'Only the giver can view all claims for this listing');
    }

    return Array.from(this.db.memory.claims.values())
      .filter((c) => c.listingId === listingId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toClaimDto);
  }

  public listMyClaims(userId: string): { incoming: ClaimDto[]; outgoing: ClaimDto[] } {
    const incoming: ClaimDto[] = [];
    const outgoing: ClaimDto[] = [];
    for (const claim of this.db.memory.claims.values()) {
      if (claim.giverId === userId) incoming.push(toClaimDto(claim));
      if (claim.requesterId === userId) outgoing.push(toClaimDto(claim));
    }
    incoming.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    outgoing.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { incoming, outgoing };
  }
}
