import type { FastifyInstance } from 'fastify';
import {
  CreateReportSchema,
  ModerateImageRequestSchema,
  PresignUploadRequestSchema,
} from '@pass-it-on/shared';
import type { CryptoService } from '../../core/crypto.js';
import { createAuthGuard } from '../../plugins/security.js';
import { MediaError, type R2StorageService } from './r2-storage.service.js';
import type { GeminiVisionModerationService } from '../moderation/gemini-vision.service.js';
import { ReportError, type ReportsService } from '../reports/reports.service.js';

export function registerMediaAndModerationRoutes(
  app: FastifyInstance,
  deps: {
    r2Service: R2StorageService;
    moderationService: GeminiVisionModerationService;
    reportsService: ReportsService;
    crypto: CryptoService;
  },
): void {
  const requireAuth = createAuthGuard(deps.crypto);

  app.post('/v1/media/presign', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = PresignUploadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const presigned = deps.r2Service.createPresignedUpload(req.principal!.userId, parsed.data);
      return reply.code(200).send(presigned);
    } catch (err) {
      if (err instanceof MediaError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/moderation/analyze', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = ModerateImageRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    const result = await deps.moderationService.analyze(parsed.data);
    return reply.code(200).send({ moderation: result });
  });

  app.post('/v1/reports', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = CreateReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const report = await deps.reportsService.submitReport(req.principal!.userId, parsed.data);
      return reply.code(201).send({ report });
    } catch (err) {
      if (err instanceof ReportError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });
}
