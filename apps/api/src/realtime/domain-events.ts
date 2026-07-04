import type { Member, Message, PresenceChangedEvent } from '@chat-app/shared';

/**
 * Domain events (EventEmitter2). Services emit these; only the gateway listens and
 * translates them into socket emissions — services never touch sockets.
 */
export const MESSAGE_CREATED = 'message.created';
export const PRESENCE_CHANGED = 'presence.changed';
export const MEMBER_JOINED = 'member.joined';

export type MessageCreatedPayload = Message;
export type PresenceChangedPayload = PresenceChangedEvent;
export interface MemberJoinedPayload {
  serverId: string;
  member: Member;
}
