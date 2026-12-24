import pg from 'pg';
import type {
  ClaimStatus,
  ItemCondition,
  ListingCategory,
  ListingStatus,
  ReportReason,
  ReportStatus,
  UserRole,
} from '@pass-it-on/shared';
import type { AppConfig } from './config.js';

export interface UserRecord {
  id: string;
  phoneHash: string;
  phoneEncrypted: string | null;
  displayName: string;
  avatarUrl: string | null;
  neighborhoodLabel: string | null;
  homeLocation: { lat: number; lng: number } | null;
  homeH3Res7: string | null;
  role: UserRole;
  itemsGivenCount: number;
  itemsReceivedCount: number;
  noShowCount: number;
  reliabilityScore: number;
  isSuspended: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  deviceFingerprint: string;
  userAgent: string | null;
  ipAddress: string | null;
  rotatedAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface ListingRecord {
  id: string;
  giverId: string;
  title: string;
  description: string;
  category: ListingCategory;
  condition: ItemCondition;
  status: ListingStatus;
  photoUrls: string[];
  pickupNotes: string | null;
  approxLat: number;
  approxLng: number;
  h3Res7: string;
  neighborhoodLabel: string | null;
  aiTags: string[];
  reportCount: number;
  approvedClaimId: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimRecord {
  id: string;
  listingId: string;
  requesterId: string;
  giverId: string;
  status: ClaimStatus;
  note: string;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  noShowReportedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MessageRecord {
  id: string;
  claimId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface ReviewRecord {
  id: string;
  claimId: string;
  reviewerId: string;
  revieweeId: string;
  wasPunctual: boolean;
  wasAsDescribed: boolean;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  listingId: string;
  reporterId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface IdempotencyRecord {
  key: string;
  userId: string;
  method: string;
  path: string;
  statusCode: number;
  responseBody: unknown;
  createdAt: string;
}

/**
 * In-memory relational store with per-key async mutex locking
 * (mirrors PostgreSQL SELECT ... FOR UPDATE row locking semantics for fast local/CI testing).
 */
export class MemoryStore {
  public readonly users = new Map<string, UserRecord>();
  public readonly usersByPhoneHash = new Map<string, string>();
  public readonly sessions = new Map<string, AuthSessionRecord>();
  public readonly sessionsByTokenHash = new Map<string, string>();
  public readonly listings = new Map<string, ListingRecord>();
  public readonly claims = new Map<string, ClaimRecord>();
  public readonly messages = new Map<string, MessageRecord[]>();
  public readonly reviews = new Map<string, ReviewRecord>();
  public readonly reports = new Map<string, ReportRecord>();
  public readonly auditLogs: AuditLogRecord[] = [];
  public readonly idempotencyKeys = new Map<string, IdempotencyRecord>();

  private readonly locks = new Map<string, Promise<void>>();

  /**
   * Acquires an exclusive lock for a resource key (e.g., listingId) to mirror SELECT ... FOR UPDATE.
   */
  public async withRowLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(lockKey) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chain = previous.then(() => current);
    this.locks.set(lockKey, chain);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(lockKey) === chain) {
        this.locks.delete(lockKey);
      }
    }
  }
}

export class DatabaseContext {
  public readonly mode: 'memory' | 'postgres';
  public readonly memory: MemoryStore;
  public readonly primaryPool: pg.Pool | null;
  public readonly replicaPool: pg.Pool | null;

  constructor(config: AppConfig) {
    this.mode = config.storageMode;
    this.memory = new MemoryStore();

    if (config.storageMode === 'postgres' && config.databaseUrl) {
      this.primaryPool = new pg.Pool({
        connectionString: config.databaseUrl,
        max: 20,
        idleTimeoutMillis: 30_000,
      });
      this.replicaPool = new pg.Pool({
        connectionString: config.databaseReplicaUrl || config.databaseUrl,
        max: 40,
        idleTimeoutMillis: 30_000,
      });
    } else {
      this.primaryPool = null;
      this.replicaPool = null;
    }
  }

  public async withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    if (!this.primaryPool) {
      throw new Error('withTransaction called without Postgres primaryPool');
    }
    const client = await this.primaryPool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async healthCheck(): Promise<boolean> {
    if (this.mode === 'memory') return true;
    if (!this.primaryPool) return false;
    await this.primaryPool.query('SELECT 1');
    return true;
  }

  public async close(): Promise<void> {
    await Promise.all([this.primaryPool?.end(), this.replicaPool?.end()]);
  }
}
