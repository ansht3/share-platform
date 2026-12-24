import { z } from 'zod';

export const SendMessageSchema = z
  .object({
    body: z.string().min(1).max(1000),
  })
  .strict();
export type SendMessageInput = z.infer<typeof SendMessageSchema>;

export const ChatMessageDtoSchema = z.object({
  id: z.string().uuid(),
  claimId: z.string().uuid(),
  senderId: z.string().uuid(),
  body: z.string(),
  createdAt: z.string().datetime(),
});
export type ChatMessageDto = z.infer<typeof ChatMessageDtoSchema>;

export const PushNotificationJobSchema = z.object({
  recipientUserId: z.string().uuid(),
  type: z.enum([
    'claim_received',
    'claim_approved',
    'claim_declined',
    'chat_message',
    'pickup_completed',
    'no_show_reported',
  ]),
  title: z.string().max(120),
  body: z.string().max(300),
  data: z.record(z.string()).default({}),
});
export type PushNotificationJob = z.infer<typeof PushNotificationJobSchema>;
