import crypto from 'node:crypto';
import type { ChatMessageDto } from '@pass-it-on/shared';
import type { DatabaseContext, MessageRecord } from '../../core/db.js';
import type { PushNotificationQueue } from '../notifications/push-queue.js';

export class ChatError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ChatService {
  private readonly roomSockets = new Map<string, Set<{ send: (data: string) => void }>>();

  constructor(
    private readonly db: DatabaseContext,
    private readonly pushQueue: PushNotificationQueue,
  ) {}

  /**
   * Strict 1-on-1 chat gating: ONLY allowed when claim status is `approved` or `completed`
   * AND the caller is one of the two participants (giver or requester). Returns 403 otherwise.
   */
  public assertChatAccess(claimId: string, userId: string): {
    giverId: string;
    requesterId: string;
    recipientId: string;
  } {
    const claim = this.db.memory.claims.get(claimId);
    if (!claim) {
      throw new ChatError(404, 'claim_not_found', 'Claim not found');
    }

    const isParticipant = claim.giverId === userId || claim.requesterId === userId;
    if (!isParticipant) {
      throw new ChatError(403, 'chat_forbidden', 'You are not a participant in this claim');
    }

    if (claim.status !== 'approved' && claim.status !== 'completed') {
      throw new ChatError(
        403,
        'chat_locked',
        'Chat is only unlocked for approved or completed claims',
      );
    }

    return {
      giverId: claim.giverId,
      requesterId: claim.requesterId,
      recipientId: claim.giverId === userId ? claim.requesterId : claim.giverId,
    };
  }

  public getMessages(claimId: string, userId: string): ChatMessageDto[] {
    this.assertChatAccess(claimId, userId);
    return (this.db.memory.messages.get(claimId) ?? []).map((m) => ({
      id: m.id,
      claimId: m.claimId,
      senderId: m.senderId,
      body: m.body,
      createdAt: m.createdAt,
    }));
  }

  public sendMessage(claimId: string, senderId: string, body: string): ChatMessageDto {
    const { recipientId } = this.assertChatAccess(claimId, senderId);
    const record: MessageRecord = {
      id: crypto.randomUUID(),
      claimId,
      senderId,
      body,
      createdAt: new Date().toISOString(),
    };

    const list = this.db.memory.messages.get(claimId) ?? [];
    list.push(record);
    this.db.memory.messages.set(claimId, list);

    // Broadcast to connected WebSocket clients in the claim room
    const sockets = this.roomSockets.get(claimId);
    if (sockets) {
      const frame = JSON.stringify({ event: 'message', data: record });
      for (const sock of sockets) {
        try {
          sock.send(frame);
        } catch {
          // Ignore disconnected socket
        }
      }
    }

    this.pushQueue.enqueue({
      recipientUserId: recipientId,
      type: 'chat_message',
      title: 'New pickup message',
      body: body.slice(0, 120),
      data: { claimId, messageId: record.id },
    });

    return record;
  }

  public registerSocket(claimId: string, socket: { send: (data: string) => void }): () => void {
    const set = this.roomSockets.get(claimId) ?? new Set();
    set.add(socket);
    this.roomSockets.set(claimId, set);
    return () => {
      set.delete(socket);
      if (set.size === 0) this.roomSockets.delete(claimId);
    };
  }
}
