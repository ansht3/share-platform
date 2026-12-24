import type { FastifyInstance } from 'fastify';
import { CreateReviewSchema } from '@pass-it-on/shared';
import type { CryptoService } from '../../core/crypto.js';
import { createAuthGuard } from '../../plugins/security.js';
import { ReviewError, type ReviewsService } from './reviews.service.js';

export function registerReviewsRoutes(
  app: FastifyInstance,
  deps: { reviewsService: ReviewsService; crypto: CryptoService },
): void {
  const requireAuth = createAuthGuard(deps.crypto);

  app.post('/v1/reviews', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = CreateReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const review = deps.reviewsService.createReview(req.principal!.userId, parsed.data);
      return reply.code(201).send({ review });
    } catch (err) {
      if (err instanceof ReviewError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });
}
