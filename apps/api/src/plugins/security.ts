import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import type { UserRole } from '@pass-it-on/shared';
import type { AppConfig } from '../core/config.js';
import type { CryptoService } from '../core/crypto.js';
import type { RedisLike } from '../core/redis.js';
import { scrubSensitiveFields } from '../core/dto-scrubber.js';

export interface AuthenticatedPrincipal {
  userId: string;
  role: UserRole;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    principal?: AuthenticatedPrincipal;
  }
}

export async function registerSecurityPlugins(
  app: FastifyInstance,
  deps: { config: AppConfig; crypto: CryptoService; redis: RedisLike },
): Promise<void> {
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', deps.config.cdnBaseUrl],
      },
    },
    hsts: { maxAge: 31_536_000, includeSubDomains: true },
  });

  await app.register(cors, {
    origin: deps.config.nodeEnv === 'production' ? deps.config.corsOrigins : true,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Device-Fingerprint'],
  });

  // Response DTO scrubber hook — guarantees private fields never leave the API
  app.addHook('onSend', async (_req, reply, payload) => {
    const contentType = reply.getHeader('content-type');
    if (typeof payload === 'string' && String(contentType ?? '').includes('application/json')) {
      try {
        const parsed = JSON.parse(payload) as unknown;
        return JSON.stringify(scrubSensitiveFields(parsed));
      } catch {
        return payload;
      }
    }
    return payload;
  });
}

export function createAuthGuard(crypto: CryptoService) {
  return async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'unauthorized', message: 'Missing bearer token' });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const payload = crypto.verifyAccessToken(token);
    if (!payload) {
      return reply.code(401).send({ error: 'unauthorized', message: 'Invalid or expired access token' });
    }

    req.principal = {
      userId: payload.sub,
      role: payload.role,
      sessionId: payload.sid,
    };
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async function roleGuard(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!req.principal) {
      return reply.code(401).send({ error: 'unauthorized', message: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.principal.role)) {
      return reply.code(403).send({ error: 'forbidden', message: 'Insufficient role permissions' });
    }
  };
}

export function createRateLimitHook(
  redis: RedisLike,
  opts: { prefix: string; maxRequests: number; windowMs: number; keyFn?: (req: FastifyRequest) => string },
) {
  return async function rateLimitHook(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const rawKey = opts.keyFn ? opts.keyFn(req) : req.ip;
    const result = await redis.slidingWindowLimit(
      `rl:${opts.prefix}:${rawKey}`,
      opts.maxRequests,
      opts.windowMs,
    );

    reply.header('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      reply.header('Retry-After', String(Math.ceil(result.resetAfterMs / 1000)));
      return reply.code(429).send({
        error: 'rate_limited',
        message: 'Too many requests, please retry later',
      });
    }
  };
}
