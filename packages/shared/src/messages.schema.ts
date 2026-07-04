import { z } from 'zod';
import { PublicUserSchema } from './auth.schema.js';

export const MessageSchema = z.object({
  /** BigInt DB identity serialized as string — also the pagination cursor. */
  id: z.string().min(1),
  channelId: z.string().min(1),
  author: PublicUserSchema,
  content: z.string().min(1).max(2000),
  createdAt: z.iso.datetime(),
  /** Echo of the sender's nonce, used client-side to reconcile optimistic messages. */
  nonce: z.string().optional(),
});
export type Message = z.infer<typeof MessageSchema>;

export const SendMessageInputSchema = z.object({
  channelId: z.string().min(1),
  content: z.string().trim().min(1).max(2000),
  nonce: z.string().min(1).max(64),
});
export type SendMessageInput = z.infer<typeof SendMessageInputSchema>;

/** Cursor page, newest first; `nextCursor` null when history is exhausted. */
export const MessagesPageSchema = z.object({
  items: z.array(MessageSchema),
  nextCursor: z.string().nullable(),
});
export type MessagesPage = z.infer<typeof MessagesPageSchema>;
