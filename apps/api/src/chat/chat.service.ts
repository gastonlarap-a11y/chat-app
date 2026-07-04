import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DmChannel } from '@chat-app/shared';
import { toPublicUser } from '../common/user.mapper';
import { PrismaService } from '../prisma/prisma.service';

/** Canonical DM key: the two user ids sorted — one row per pair, no duplicates. */
export function dmKeyFor(userA: string, userB: string): string {
  return [userA, userB].sort().join(':');
}

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  /** Opens (or returns the existing) DM between the caller and another user. */
  async openDm(userId: string, otherUserId: string): Promise<DmChannel> {
    if (userId === otherUserId) {
      throw new BadRequestException('Cannot open a DM with yourself');
    }
    const other = await this.prisma.user.findUnique({
      where: { id: otherUserId },
    });
    if (!other) {
      throw new NotFoundException('User not found');
    }
    const dmKey = dmKeyFor(userId, otherUserId);
    const existing = await this.prisma.channel.findUnique({ where: { dmKey } });
    const channel =
      existing ??
      (await this.prisma.channel.create({
        data: {
          type: 'dm',
          dmKey,
          participants: {
            create: [{ userId }, { userId: otherUserId }],
          },
        },
      }));
    return {
      id: channel.id,
      type: 'dm',
      serverId: null,
      name: null,
      other: toPublicUser(other),
    };
  }

  async listDms(userId: string): Promise<DmChannel[]> {
    const channels = await this.prisma.channel.findMany({
      where: { type: 'dm', participants: { some: { userId } } },
      include: { participants: { include: { user: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return channels.flatMap((channel) => {
      const other = channel.participants.find((p) => p.userId !== userId);
      if (!other) {
        return []; // Corrupt row (single-participant DM) — skip rather than crash.
      }
      return [
        {
          id: channel.id,
          type: 'dm' as const,
          serverId: null,
          name: null,
          other: toPublicUser(other.user),
        },
      ];
    });
  }

  /**
   * Single authorization point for reading/writing a channel, used by the messages
   * service and by the gateway's `channel:join` (authorize at subscribe time).
   */
  async assertChannelAccess(userId: string, channelId: string): Promise<void> {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      select: { type: true, serverId: true },
    });
    if (!channel) {
      throw new NotFoundException('Channel not found');
    }
    if (channel.type === 'dm') {
      const participant = await this.prisma.dmParticipant.findUnique({
        where: { channelId_userId: { channelId, userId } },
      });
      if (!participant) {
        throw new ForbiddenException('Not a participant of this DM');
      }
      return;
    }
    if (!channel.serverId) {
      throw new ForbiddenException('Channel has no server');
    }
    const membership = await this.prisma.serverMember.findUnique({
      where: { serverId_userId: { serverId: channel.serverId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException('Not a member of this lobby');
    }
  }
}
