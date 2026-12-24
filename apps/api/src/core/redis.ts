import { Redis } from 'ioredis';
import type { AppConfig } from './config.js';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterMs: number;
}

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
  slidingWindowLimit(key: string, maxRequests: number, windowMs: number): Promise<RateLimitResult>;
  close(): Promise<void>;
}

interface MemoryEntry {
  value: string;
  expiresAt: number | null;
}

export class MemoryRedisClient implements RedisLike {
  private readonly store = new Map<string, MemoryEntry>();
  private readonly windows = new Map<string, number[]>();

  public async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  public async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value, expiresAt });
  }

  public async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  public async delByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  public async slidingWindowLimit(
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (this.windows.get(key) ?? []).filter((t) => t > cutoff);

    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0] ?? now;
      this.windows.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        resetAfterMs: Math.max(0, oldest + windowMs - now),
      };
    }

    timestamps.push(now);
    this.windows.set(key, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - timestamps.length),
      resetAfterMs: windowMs,
    };
  }

  public async close(): Promise<void> {
    this.store.clear();
    this.windows.clear();
  }
}

export class IoredisClient implements RedisLike {
  private readonly client: Redis;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
  }

  public async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  public async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  public async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  public async delByPrefix(prefix: string): Promise<void> {
    let cursor = '0';
    do {
      const [next, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = next;
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } while (cursor !== '0');
  }

  public async slidingWindowLimit(
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;
    const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;

    const pipeline = this.client.pipeline();
    pipeline.zremrangebyscore(key, 0, cutoff);
    pipeline.zcard(key);
    const res = await pipeline.exec();
    const count = Number(res?.[1]?.[1] ?? 0);

    if (count >= maxRequests) {
      return { allowed: false, remaining: 0, resetAfterMs: windowMs };
    }

    await this.client
      .pipeline()
      .zadd(key, now, member)
      .pexpire(key, windowMs)
      .exec();

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - count - 1),
      resetAfterMs: windowMs,
    };
  }

  public async close(): Promise<void> {
    await this.client.quit();
  }
}

export function createRedisClient(config: AppConfig): RedisLike {
  if (config.redisUrl && config.storageMode === 'postgres') {
    return new IoredisClient(config.redisUrl);
  }
  return new MemoryRedisClient();
}
