import { z } from 'zod';
import { PresenceStatusSchema } from './auth.schema.js';
import { MemberSchema } from './chat.schema.js';
import { MessageSchema, SendMessageInputSchema } from './messages.schema.js';
import type { Message } from './messages.schema.js';
import type { Member } from './chat.schema.js';

/** Client heartbeat cadence and the server threshold to consider a user stale (auto-away). */
export const HEARTBEAT_INTERVAL_MS = 30_000;
export const PRESENCE_STALE_MS = 90_000;

/** Clients may never claim "offline" — that is derived from disconnects server-side. */
export const PresenceUpdateInputSchema = z.object({
  status: PresenceStatusSchema.exclude(['offline']),
});
export type PresenceUpdateInput = z.infer<typeof PresenceUpdateInputSchema>;

export const PresenceChangedEventSchema = z.object({
  userId: z.string().min(1),
  status: PresenceStatusSchema,
});
export type PresenceChangedEvent = z.infer<typeof PresenceChangedEventSchema>;

export const ChannelJoinInputSchema = z.object({
  channelId: z.string().min(1),
});
export type ChannelJoinInput = z.infer<typeof ChannelJoinInputSchema>;

export const MessageAckSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), message: MessageSchema }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type MessageAck = z.infer<typeof MessageAckSchema>;

export interface BasicAck {
  ok: boolean;
  error?: string;
}

export interface MemberJoinedEvent {
  serverId: string;
  member: Member;
}

/**
 * socket.io event maps — the realtime contract, typed on BOTH ends:
 * `Server<ClientToServerEvents, ServerToClientEvents>` (api) and
 * `Socket<ServerToClientEvents, ClientToServerEvents>` (web).
 */
export interface ClientToServerEvents {
  'presence:update': (input: PresenceUpdateInput) => void;
  'presence:heartbeat': () => void;
  'channel:join': (input: ChannelJoinInput, ack: (res: BasicAck) => void) => void;
  'channel:leave': (input: ChannelJoinInput) => void;
  'message:send': (
    input: z.infer<typeof SendMessageInputSchema>,
    ack: (res: MessageAck) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'presence:changed': (event: PresenceChangedEvent) => void;
  'message:new': (message: Message) => void;
  'member:joined': (event: MemberJoinedEvent) => void;
}
