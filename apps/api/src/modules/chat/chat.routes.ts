import type { FastifyInstance } from 'fastify';
import { SendMessageSchema } from '@pass-it-on/shared';
import type { CryptoService } from '../../core/crypto.js';
import { createAuthGuard } from '../../plugins/security.js';
import { ChatError, type ChatService } from './chat.service.js';

export function registerChatRoutes(
  app: FastifyInstance,
  deps: { chatService: ChatService; crypto: CryptoService },
): void {
  const requireAuth = createAuthGuard(deps.crypto);

  app.get('/v1/claims/:id/messages', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const messages = deps.chatService.getMessages(id, req.principal!.userId);
      return reply.code(200).send({ messages });
    } catch (err) {
      if (err instanceof ChatError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post('/v1/claims/:id/messages', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = SendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    }

    try {
      const message = deps.chatService.sendMessage(id, req.principal!.userId, parsed.data.body);
      return reply.code(201).send({ message });
    } catch (err) {
      if (err instanceof ChatError) {
        return reply.code(err.statusCode).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  // WebSocket 1-on-1 chat gateway strictly gated by JWT + approved/completed claim participant check
  app.get('/v1/ws/chat/:claimId', { websocket: true }, (socket, req) => {
    const { claimId } = req.params as { claimId: string };
    const query = req.query as { token?: string };
    const authHeader = req.headers.authorization;
    const rawToken =
      query.token || (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);

    const payload = rawToken ? deps.crypto.verifyAccessToken(rawToken) : null;
    if (!payload) {
      socket.close(4401, 'Unauthorized');
      return;
    }

    try {
      deps.chatService.assertChatAccess(claimId, payload.sub);
    } catch {
      socket.close(4403, 'Chat forbidden or locked');
      return;
    }

    const unregister = deps.chatService.registerSocket(claimId, socket);
    socket.on('message', (raw: Buffer | string) => {
      try {
        const parsed = SendMessageSchema.safeParse(JSON.parse(raw.toString()));
        if (parsed.success) {
          deps.chatService.sendMessage(claimId, payload.sub, parsed.data.body);
        }
      } catch {
        socket.send(JSON.stringify({ event: 'error', message: 'Invalid message frame' }));
      }
    });

    socket.on('close', unregister);
  });
}
