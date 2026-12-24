import type { FastifyInstance } from 'fastify';
import {
  LogoutRequestSchema,
  OtpRequestSchema,
  OtpVerifySchema,
  RefreshTokenRequestSchema,
} from '@pass-it-on/shared';
import type { CryptoService } from '../../core/crypto.js';
import { createAuthGuard } from '../../plugins/security.js';
import { AuthError, type AuthService } from './auth.service.js';

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: { authService: AuthService; crypto: CryptoService },
): void {
  const requireAuth = createAuthGuard(deps.crypto);

  app.post('/v1/auth/otp/request', async (req, reply) => {
    const parsed = OtpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const result = await deps.authService.requestOtp(parsed.data.phone, req.ip);
      return reply.code(200).send(result);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/auth/otp/verify', async (req, reply) => {
    const parsed = OtpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const tokens = await deps.authService.verifyOtp(parsed.data, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return reply.code(200).send(tokens);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/auth/refresh', async (req, reply) => {
    const parsed = RefreshTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const tokens = await deps.authService.refreshSession(parsed.data, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return reply.code(200).send(tokens);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/auth/logout', { preHandler: [requireAuth] }, async (req, reply) => {
    const parsed = LogoutRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    await deps.authService.logout(req.principal!.sessionId, parsed.data.refreshToken);
    return reply.code(204).send();
  });

  app.get('/v1/me', { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const user = await deps.authService.getProfile(req.principal!.userId);
      return reply.code(200).send({ user });
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });
}
