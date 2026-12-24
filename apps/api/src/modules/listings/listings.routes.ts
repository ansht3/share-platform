import type { FastifyInstance } from 'fastify';
import { CreateListingSchema, FeedQuerySchema, UpdateListingSchema } from '@pass-it-on/shared';
import type { CryptoService } from '../../core/crypto.js';
import { createAuthGuard, requireRole } from '../../plugins/security.js';
import { ListingError, type ListingsService } from './listings.service.js';

export function registerListingsRoutes(
  app: FastifyInstance,
  deps: { listingsService: ListingsService; crypto: CryptoService },
): void {
  const requireAuth = createAuthGuard(deps.crypto);

  app.post('/v1/listings', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = CreateListingSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    const listing = await deps.listingsService.createListing(req.principal!.userId, parsed.data);
    return reply.code(201).send({ listing });
  });

  app.get('/v1/listings/feed', async (req, reply) => {
    const parsed = FeedQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    const feed = await deps.listingsService.getFeed(parsed.data);
    return reply.code(200).send(feed);
  });

  app.get('/v1/listings/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const listing = await deps.listingsService.getListingById(id);
      return reply.code(200).send({ listing });
    } catch (err) {
      if (err instanceof ListingError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.patch('/v1/listings/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = UpdateListingSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const listing = await deps.listingsService.updateListing(
        id,
        req.principal!.userId,
        parsed.data,
      );
      return reply.code(200).send({ listing });
    } catch (err) {
      if (err instanceof ListingError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/listings/:id/cancel', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const listing = await deps.listingsService.cancelListing(id, req.principal!.userId);
      return reply.code(200).send({ listing });
    } catch (err) {
      if (err instanceof ListingError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post(
    '/v1/listings/admin/expire-stale',
    { preHandler: [requireAuth, requireRole('admin', 'moderator')] },
    async (_req, reply) => {
      const expiredCount = await deps.listingsService.expireStaleListings();
      return reply.code(200).send({ expiredCount });
    },
  );
}
