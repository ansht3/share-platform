import crypto from 'node:crypto';
import {
  INVARIANTS,
  type CreateReportInput,
  type ReportResponse,
} from '@pass-it-on/shared';
import type { DatabaseContext, ReportRecord } from '../../core/db.js';
import type { ListingsService } from '../listings/listings.service.js';

export class ReportError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ReportsService {
  constructor(
    private readonly db: DatabaseContext,
    private readonly listingsService: ListingsService,
  ) {}

  public async submitReport(
    reporterId: string,
    input: CreateReportInput,
  ): Promise<ReportResponse> {
    const listing = this.db.memory.listings.get(input.listingId);
    if (!listing) {
      throw new ReportError(404, 'listing_not_found', 'Listing not found');
    }

    // Enforce unique reporter per listing so one user cannot inflate report_count
    for (const existing of this.db.memory.reports.values()) {
      if (existing.listingId === input.listingId && existing.reporterId === reporterId) {
        throw new ReportError(409, 'duplicate_report', 'You have already reported this listing');
      }
    }

    const nowIso = new Date().toISOString();
    listing.reportCount += 1;
    const shouldAutoHide = listing.reportCount >= INVARIANTS.AUTO_HIDE_UNIQUE_REPORT_THRESHOLD;

    if (shouldAutoHide && listing.status !== 'hidden') {
      listing.status = 'hidden';
      listing.updatedAt = nowIso;
      this.db.memory.auditLogs.push({
        id: crypto.randomUUID(),
        actorId: reporterId,
        action: 'listing.auto_hidden_reports',
        entityType: 'listing',
        entityId: listing.id,
        metadata: { uniqueReportCount: listing.reportCount, reason: input.reason },
        createdAt: nowIso,
      });
      await this.listingsService.invalidateCellCache(listing.h3Res7);
    }

    const record: ReportRecord = {
      id: crypto.randomUUID(),
      listingId: input.listingId,
      reporterId,
      reason: input.reason,
      details: input.details ?? null,
      status: shouldAutoHide ? 'auto_hidden' : 'open',
      createdAt: nowIso,
    };
    this.db.memory.reports.set(record.id, record);

    return {
      id: record.id,
      listingId: record.listingId,
      reason: record.reason,
      status: record.status,
      listingAutoHidden: shouldAutoHide,
      createdAt: record.createdAt,
    };
  }
}
