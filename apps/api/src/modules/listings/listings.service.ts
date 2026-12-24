import crypto from 'node:crypto';
import {
  formatRoundedDistanceBadge,
  getH3Res7Cell,
  getH3SearchCells,
  haversineDistanceMeters,
  INVARIANTS,
  jitterCoordinates,
  type CreateListingInput,
  type FeedQuery,
  type FeedResponse,
  type PublicListing,
  type UpdateListingInput,
} from '@pass-it-on/shared';
import type { DatabaseContext, ListingRecord } from '../../core/db.js';
import type { RedisLike } from '../../core/redis.js';

export class ListingError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface FeedCursor {
  createdAt: string;
  id: string;
}

function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw?: string): FeedCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<FeedCursor>;
    if (typeof parsed.createdAt === 'string' && typeof parsed.id === 'string') {
      return { createdAt: parsed.createdAt, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export class ListingsService {
  constructor(
    private readonly db: DatabaseContext,
    private readonly redis: RedisLike,
  ) {}

  public async createListing(giverId: string, input: CreateListingInput): Promise<PublicListing> {
    const jittered = jitterCoordinates(
      input.exactLocation,
      INVARIANTS.JITTER_MIN_METERS,
      INVARIANTS.JITTER_MAX_METERS,
    );
    const h3Res7 = getH3Res7Cell(jittered.lat, jittered.lng);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + INVARIANTS.STALE_LISTING_TTL_DAYS * 24 * 60 * 60 * 1000,
    );

    const record: ListingRecord = {
      id: crypto.randomUUID(),
      giverId,
      title: input.title,
      description: input.description,
      category: input.category,
      condition: input.condition,
      status: 'available',
      photoUrls: input.photoUrls,
      pickupNotes: input.pickupNotes ?? null,
      approxLat: jittered.lat,
      approxLng: jittered.lng,
      h3Res7,
      neighborhoodLabel: input.neighborhoodLabel ?? null,
      aiTags: input.aiTags ?? [],
      reportCount: 0,
      approvedClaimId: null,
      expiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    this.db.memory.listings.set(record.id, record);
    await this.invalidateCellCache(h3Res7);
    return this.toPublicListing(record);
  }

  public async getFeed(query: FeedQuery): Promise<FeedResponse> {
    const searchCells = getH3SearchCells(query.lat, query.lng, query.radiusMeters);
    const centerCell = searchCells[0] ?? getH3Res7Cell(query.lat, query.lng);
    const cacheKey = `feed:${centerCell}:${query.radiusMeters}:${query.category ?? 'all'}:${query.cursor ?? 'first'}:${query.limit}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as FeedResponse;
    }

    const cellSet = new Set(searchCells);
    const cursor = decodeCursor(query.cursor);
    const nowMs = Date.now();

    const matched: Array<{ record: ListingRecord; distanceMeters: number }> = [];
    for (const record of this.db.memory.listings.values()) {
      if (record.status !== 'available') continue;
      if (new Date(record.expiresAt).getTime() <= nowMs) continue;
      if (query.category && record.category !== query.category) continue;
      if (!cellSet.has(record.h3Res7)) continue;

      const distanceMeters = haversineDistanceMeters(
        { lat: query.lat, lng: query.lng },
        { lat: record.approxLat, lng: record.approxLng },
      );
      if (distanceMeters > query.radiusMeters) continue;

      matched.push({ record, distanceMeters });
    }

    // Sort descending by (createdAt, id) matching idx_listings_available_h3_cursor
    matched.sort((a, b) => {
      if (a.record.createdAt !== b.record.createdAt) {
        return b.record.createdAt.localeCompare(a.record.createdAt);
      }
      return b.record.id.localeCompare(a.record.id);
    });

    const filtered = cursor
      ? matched.filter(({ record }) => {
          if (record.createdAt < cursor.createdAt) return true;
          if (record.createdAt === cursor.createdAt && record.id < cursor.id) return true;
          return false;
        })
      : matched;

    const page = filtered.slice(0, query.limit);
    const hasMore = filtered.length > query.limit;
    const lastItem = page[page.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? encodeCursor({ createdAt: lastItem.record.createdAt, id: lastItem.record.id })
        : null;

    const response: FeedResponse = {
      items: page.map(({ record, distanceMeters }) =>
        this.toPublicListing(record, distanceMeters),
      ),
      nextCursor,
    };

    // Short 15s H3-partitioned feed cache
    await this.redis.set(cacheKey, JSON.stringify(response), 15);
    return response;
  }

  public async getListingById(listingId: string): Promise<PublicListing> {
    const record = this.db.memory.listings.get(listingId);
    if (!record || record.status === 'hidden') {
      throw new ListingError(404, 'listing_not_found', 'Listing not found');
    }
    return this.toPublicListing(record);
  }

  public async updateListing(
    listingId: string,
    giverId: string,
    input: UpdateListingInput,
  ): Promise<PublicListing> {
    const record = this.db.memory.listings.get(listingId);
    if (!record) {
      throw new ListingError(404, 'listing_not_found', 'Listing not found');
    }
    if (record.giverId !== giverId) {
      throw new ListingError(403, 'forbidden', 'Only the giver can update this listing');
    }
    if (record.status !== 'available') {
      throw new ListingError(409, 'invalid_state', 'Only available listings can be updated');
    }

    if (input.title !== undefined) record.title = input.title;
    if (input.description !== undefined) record.description = input.description;
    if (input.category !== undefined) record.category = input.category;
    if (input.condition !== undefined) record.condition = input.condition;
    if (input.pickupNotes !== undefined) record.pickupNotes = input.pickupNotes;
    record.updatedAt = new Date().toISOString();

    await this.invalidateCellCache(record.h3Res7);
    return this.toPublicListing(record);
  }

  public async cancelListing(listingId: string, giverId: string): Promise<PublicListing> {
    const record = this.db.memory.listings.get(listingId);
    if (!record) {
      throw new ListingError(404, 'listing_not_found', 'Listing not found');
    }
    if (record.giverId !== giverId) {
      throw new ListingError(403, 'forbidden', 'Only the giver can cancel this listing');
    }
    if (record.status === 'completed') {
      throw new ListingError(409, 'invalid_state', 'Completed listings cannot be cancelled');
    }

    record.status = 'cancelled';
    record.updatedAt = new Date().toISOString();
    await this.invalidateCellCache(record.h3Res7);
    return this.toPublicListing(record);
  }

  /**
   * Background worker method: expires available listings older than 14 days.
   */
  public async expireStaleListings(nowMs: number = Date.now()): Promise<number> {
    let count = 0;
    const nowIso = new Date(nowMs).toISOString();
    for (const record of this.db.memory.listings.values()) {
      if (record.status === 'available' && new Date(record.expiresAt).getTime() <= nowMs) {
        record.status = 'expired';
        record.updatedAt = nowIso;
        this.db.memory.auditLogs.push({
          id: crypto.randomUUID(),
          actorId: null,
          action: 'listing.auto_expired',
          entityType: 'listing',
          entityId: record.id,
          metadata: { reason: '14_day_ttl' },
          createdAt: nowIso,
        });
        await this.invalidateCellCache(record.h3Res7);
        count++;
      }
    }
    return count;
  }

  public async invalidateCellCache(h3Res7: string): Promise<void> {
    await this.redis.delByPrefix(`feed:${h3Res7}:`);
    // Also clear general feed prefix so overlapping k-ring caches refresh
    await this.redis.delByPrefix('feed:');
  }

  private toPublicListing(record: ListingRecord, distanceMeters?: number): PublicListing {
    const giver = this.db.memory.users.get(record.giverId);
    return {
      id: record.id,
      giverId: record.giverId,
      giver: giver
        ? {
            id: giver.id,
            displayName: giver.displayName,
            avatarUrl: giver.avatarUrl,
            neighborhoodLabel: giver.neighborhoodLabel,
            itemsGivenCount: giver.itemsGivenCount,
            reliabilityScore: giver.reliabilityScore,
          }
        : undefined,
      title: record.title,
      description: record.description,
      category: record.category,
      condition: record.condition,
      status: record.status,
      photoUrls: record.photoUrls,
      pickupNotes: record.pickupNotes,
      approxLocation: {
        lat: record.approxLat,
        lng: record.approxLng,
      },
      h3Res7: record.h3Res7,
      neighborhoodLabel: record.neighborhoodLabel,
      distanceBadge:
        distanceMeters !== undefined ? formatRoundedDistanceBadge(distanceMeters) : undefined,
      aiTags: record.aiTags,
      approvedClaimId: record.approvedClaimId,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt,
    };
  }
}
