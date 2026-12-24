import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DatabaseContext } from '../../core/db.js';

export async function runWithIdempotency<T>(
  db: DatabaseContext,
  req: FastifyRequest,
  reply: FastifyReply,
  userId: string,
  handler: () => Promise<{ statusCode: number; body: T }>,
): Promise<FastifyReply> {
  const key = req.headers['idempotency-key'];
  const normalizedKey = typeof key === 'string' && key.trim().length > 0 ? key.trim() : null;

  if (normalizedKey) {
    const compositeKey = `${userId}:${req.method}:${req.url}:${normalizedKey}`;
    const existing = db.memory.idempotencyKeys.get(compositeKey);
    if (existing) {
      reply.header('X-Idempotent-Replay', 'true');
      return reply.code(existing.statusCode).send(existing.responseBody);
    }

    const result = await handler();
    db.memory.idempotencyKeys.set(compositeKey, {
      key: normalizedKey,
      userId,
      method: req.method,
      path: req.url,
      statusCode: result.statusCode,
      responseBody: result.body,
      createdAt: new Date().toISOString(),
    });
    return reply.code(result.statusCode).send(result.body);
  }

  const result = await handler();
  return reply.code(result.statusCode).send(result.body);
}
