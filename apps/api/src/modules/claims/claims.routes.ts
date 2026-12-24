import type { FastifyInstance } from 'fastify';
import { ApproveClaimSchema, CreateClaimSchema } from '@pass-it-on/shared';
import type { CryptoService } from '../../core/crypto.js';
import type { DatabaseContext } from '../../core/db.js';
import { createAuthGuard } from '../../plugins/security.js';
import { ClaimError, type ClaimsService } from './claims.service.js';
import { runWithIdempotency } from './idempotency.js';

export function registerClaimsRoutes(
  app: FastifyInstance,
  deps: { db: DatabaseContext; claimsService: ClaimsService; crypto: CryptoService },
): void {
  const requireAuth = createAuthGuard(deps.crypto);

  app.post('/v1/listings/:id/claims', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = CreateClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      return await runWithIdempotency(deps.db, req, reply, req.principal!.userId, async () => {
        const claim = await deps.claimsService.createClaim(id, req.principal!.userId, parsed.data);
        return { statusCode: 201, body: { claim } };
      });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.get('/v1/listings/:id/claims', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const claims = deps.claimsService.listClaimsForListing(id, req.principal!.userId);
      return reply.code(200).send({ claims });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.get('/v1/claims/mine', { preHandler: [requireAuth] }, async (req, reply) => {
    const result = deps.claimsService.listMyClaims(req.principal!.userId);
    return reply.code(200).send(result);
  });

  app.post('/v1/claims/:id/approve', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = ApproveClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      return await runWithIdempotency(deps.db, req, reply, req.principal!.userId, async () => {
        const claim = await deps.claimsService.approveClaim(id, req.principal!.userId, parsed.data);
        return { statusCode: 200, body: { claim } };
      });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/claims/:id/decline', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const claim = await deps.claimsService.declineClaim(id, req.principal!.userId);
      return reply.code(200).send({ claim });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/claims/:id/withdraw', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const claim = await deps.claimsService.withdrawClaim(id, req.principal!.userId);
      return reply.code(200).send({ claim });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/claims/:id/complete', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      return await runWithIdempotency(deps.db, req, reply, req.principal!.userId, async () => {
        const claim = await deps.claimsService.completeClaim(id, req.principal!.userId);
        return { statusCode: 200, body: { claim } };
      });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/claims/:id/no-show', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      return await runWithIdempotency(deps.db, req, reply, req.principal!.userId, async () => {
        const claim = await deps.claimsService.reportNoShow(id, req.principal!.userId);
        return { statusCode: 200, body: { claim } };
      });
    } catch (err) {
      if (err instanceof ClaimError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });
}
