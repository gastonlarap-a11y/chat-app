import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import {
  ChannelJoinInputSchema,
  PresenceUpdateInputSchema,
  SendMessageInputSchema,
  type BasicAck,
  type ClientToServerEvents,
  type MessageAck,
  type ServerToClientEvents,
} from '@chat-app/shared';
import { SESSION_COOKIE } from '../auth/auth.constants';
import type { SessionPayload } from '../auth/auth.types';
import { ChatService } from '../chat/chat.service';
import { MessagesService } from '../messages/messages.service';
import { PresenceService } from '../presence/presence.service';
import { PrismaService } from '../prisma/prisma.service';
import { parseCookieHeader } from './cookie.util';
import {
  MEMBER_JOINED,
  MESSAGE_CREATED,
  PRESENCE_CHANGED,
  type MemberJoinedPayload,
  type MessageCreatedPayload,
  type PresenceChangedPayload,
} from './domain-events';

interface SocketData {
  userId: string;
}
type AppServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const serverRoom = (id: string): string => `server:${id}`;
const channelRoom = (id: string): string => `channel:${id}`;
const userRoom = (id: string): string => `user:${id}`;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected error';
}

/**
 * Transport edge only: handshake auth, room membership and socket emissions.
 * All business logic lives in the injected services; they publish domain events
 * (EventEmitter2) and this gateway fans them out to socket.io rooms.
 */
@WebSocketGateway()
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: AppServer;

  /** userId → serverIds cache: presence fan-out must never hit the DB per event. */
  private readonly userServers = new Map<string, Set<string>>();

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly chat: ChatService,
    private readonly messages: MessagesService,
  ) {}

  async handleConnection(socket: AppSocket): Promise<void> {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const payload = this.jwt.verify<SessionPayload>(
        cookies[SESSION_COOKIE] ?? '',
      );
      const userId = payload.sub;
      socket.data.userId = userId;

      const memberships = await this.prisma.serverMember.findMany({
        where: { userId },
        select: { serverId: true },
      });
      const serverIds = memberships.map((m) => m.serverId);
      await socket.join([
        userRoom(userId),
        ...serverIds.map((id) => serverRoom(id)),
      ]);
      this.userServers.set(userId, new Set(serverIds));
      this.presence.connect(userId, socket.id);
    } catch {
      // Unauthenticated sockets are dropped at the door — no anonymous connections.
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: AppSocket): void {
    const userId = socket.data.userId;
    if (!userId) {
      return;
    }
    // presence.disconnect emits the offline event synchronously while the
    // room cache is still populated; only afterwards is the cache dropped.
    const wentOffline = this.presence.disconnect(userId, socket.id);
    if (wentOffline) {
      this.userServers.delete(userId);
    }
  }

  @SubscribeMessage('presence:update')
  onPresenceUpdate(
    @ConnectedSocket() socket: AppSocket,
    @MessageBody() body: unknown,
  ): void {
    const parsed = PresenceUpdateInputSchema.safeParse(body);
    if (parsed.success) {
      this.presence.update(socket.data.userId, parsed.data.status);
    }
  }

  @SubscribeMessage('presence:heartbeat')
  onHeartbeat(@ConnectedSocket() socket: AppSocket): void {
    this.presence.heartbeat(socket.data.userId);
  }

  /** Room subscription is authorized here, per channel — not only at connect. */
  @SubscribeMessage('channel:join')
  async onChannelJoin(
    @ConnectedSocket() socket: AppSocket,
    @MessageBody() body: unknown,
  ): Promise<BasicAck> {
    const parsed = ChannelJoinInputSchema.safeParse(body);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid payload' };
    }
    try {
      await this.chat.assertChannelAccess(
        socket.data.userId,
        parsed.data.channelId,
      );
      await socket.join(channelRoom(parsed.data.channelId));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }

  @SubscribeMessage('channel:leave')
  async onChannelLeave(
    @ConnectedSocket() socket: AppSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const parsed = ChannelJoinInputSchema.safeParse(body);
    if (parsed.success) {
      await socket.leave(channelRoom(parsed.data.channelId));
    }
  }

  @SubscribeMessage('message:send')
  async onMessageSend(
    @ConnectedSocket() socket: AppSocket,
    @MessageBody() body: unknown,
  ): Promise<MessageAck> {
    const parsed = SendMessageInputSchema.safeParse(body);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid message' };
    }
    try {
      const message = await this.messages.send(socket.data.userId, parsed.data);
      return { ok: true, message };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }

  @OnEvent(MESSAGE_CREATED)
  onMessageCreated(message: MessageCreatedPayload): void {
    this.server.to(channelRoom(message.channelId)).emit('message:new', message);
  }

  @OnEvent(PRESENCE_CHANGED)
  onPresenceChanged(event: PresenceChangedPayload): void {
    const serverIds = this.userServers.get(event.userId);
    if (!serverIds || serverIds.size === 0) {
      return;
    }
    this.server
      .to([...serverIds].map((id) => serverRoom(id)))
      .emit('presence:changed', event);
  }

  @OnEvent(MEMBER_JOINED)
  onMemberJoined(payload: MemberJoinedPayload): void {
    this.server.to(serverRoom(payload.serverId)).emit('member:joined', payload);
    // If the new member is online, pull their sockets into the lobby room too.
    this.userServers.get(payload.member.user.id)?.add(payload.serverId);
    this.server
      .in(userRoom(payload.member.user.id))
      .socketsJoin(serverRoom(payload.serverId));
  }
}
