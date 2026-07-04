import { BadRequestException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Message, MessagesPage, SendMessageInput } from '@chat-app/shared';
import { ChatService } from '../chat/chat.service';
import { toPublicUser } from '../common/user.mapper';
import { PrismaService } from '../prisma/prisma.service';
import {
  MESSAGE_CREATED,
  type MessageCreatedPayload,
} from '../realtime/domain-events';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

type MessageRow = {
  id: bigint;
  channelId: string;
  content: string;
  createdAt: Date;
  author: { id: string; username: string; avatarUrl: string | null };
};

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * Keyset pagination on the BigInt identity, newest first: take limit+1 rows to
   * detect whether another page exists; the extra row's id becomes the next cursor.
   */
  async getPage(
    userId: string,
    channelId: string,
    cursor?: string,
    limit = DEFAULT_PAGE_SIZE,
  ): Promise<MessagesPage> {
    await this.chat.assertChannelAccess(userId, channelId);
    const take = Math.min(Math.max(limit, 1), MAX_PAGE_SIZE);
    const rows = await this.prisma.message.findMany({
      where: { channelId },
      orderBy: { id: 'desc' },
      take: take + 1,
      ...(cursor !== undefined && {
        cursor: { id: this.parseCursor(cursor) },
        skip: 1,
      }),
      include: { author: true },
    });
    const hasMore = rows.length > take;
    const items = (hasMore ? rows.slice(0, take) : rows).map((row) =>
      this.toDto(row),
    );
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1].id : null,
    };
  }

  async send(userId: string, input: SendMessageInput): Promise<Message> {
    await this.chat.assertChannelAccess(userId, input.channelId);
    const row = await this.prisma.message.create({
      data: {
        channelId: input.channelId,
        authorId: userId,
        content: input.content,
      },
      include: { author: true },
    });
    const message: MessageCreatedPayload = {
      ...this.toDto(row),
      // Echo the client nonce so the sender can reconcile its optimistic message.
      nonce: input.nonce,
    };
    this.events.emit(MESSAGE_CREATED, message);
    return message;
  }

  private parseCursor(cursor: string): bigint {
    try {
      return BigInt(cursor);
    } catch {
      throw new BadRequestException('Invalid cursor');
    }
  }

  private toDto(row: MessageRow): Message {
    return {
      id: row.id.toString(),
      channelId: row.channelId,
      author: toPublicUser(row.author),
      content: row.content,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
