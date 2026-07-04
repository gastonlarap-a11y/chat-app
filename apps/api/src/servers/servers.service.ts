import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomBytes } from 'node:crypto';
import type { Channel, Member, Server } from '@chat-app/shared';
import { toPublicUser } from '../common/user.mapper';
import { PresenceService } from '../presence/presence.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  MEMBER_JOINED,
  type MemberJoinedPayload,
} from '../realtime/domain-events';

const INVITE_CODE_ATTEMPTS = 3;

@Injectable()
export class ServersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly events: EventEmitter2,
  ) {}

  /** Creates the lobby with its owner membership and a default #general channel. */
  async create(ownerId: string, name: string): Promise<Server> {
    for (let attempt = 1; ; attempt += 1) {
      const inviteCode = randomBytes(4).toString('hex');
      try {
        const server = await this.prisma.server.create({
          data: {
            name,
            inviteCode,
            ownerId,
            members: { create: [{ userId: ownerId, role: 'owner' }] },
            channels: { create: [{ type: 'text', name: 'general' }] },
          },
        });
        return this.toDto(server);
      } catch (error) {
        // Retry only plausible invite-code collisions (unique violation).
        if (attempt >= INVITE_CODE_ATTEMPTS) {
          throw error;
        }
      }
    }
  }

  async listMine(userId: string): Promise<Server[]> {
    const servers = await this.prisma.server.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'asc' },
    });
    return servers.map((server) => this.toDto(server));
  }

  async join(userId: string, inviteCode: string): Promise<Server> {
    const server = await this.prisma.server.findUnique({
      where: { inviteCode },
    });
    if (!server) {
      throw new NotFoundException('Invalid invite code');
    }
    const existing = await this.prisma.serverMember.findUnique({
      where: { serverId_userId: { serverId: server.id, userId } },
    });
    if (existing) {
      throw new ConflictException('Already a member of this lobby');
    }
    const membership = await this.prisma.serverMember.create({
      data: { serverId: server.id, userId },
      include: { user: true },
    });
    const payload: MemberJoinedPayload = {
      serverId: server.id,
      member: {
        user: toPublicUser(membership.user),
        role: 'member',
        presence: this.presence.getStatus(userId),
      },
    };
    this.events.emit(MEMBER_JOINED, payload);
    return this.toDto(server);
  }

  async getMembers(userId: string, serverId: string): Promise<Member[]> {
    await this.assertMember(userId, serverId);
    const members = await this.prisma.serverMember.findMany({
      where: { serverId },
      include: { user: true },
      orderBy: { user: { username: 'asc' } },
    });
    // Presence snapshot rides along so clients can resync after (re)connecting.
    return members.map((member) => ({
      user: toPublicUser(member.user),
      role: member.role === 'owner' ? ('owner' as const) : ('member' as const),
      presence: this.presence.getStatus(member.userId),
    }));
  }

  async getChannels(userId: string, serverId: string): Promise<Channel[]> {
    await this.assertMember(userId, serverId);
    const channels = await this.prisma.channel.findMany({
      where: { serverId },
      orderBy: { createdAt: 'asc' },
    });
    return channels.map((channel) => ({
      id: channel.id,
      type: 'text' as const,
      serverId: channel.serverId,
      name: channel.name,
    }));
  }

  async createChannel(
    userId: string,
    serverId: string,
    name: string,
  ): Promise<Channel> {
    const membership = await this.assertMember(userId, serverId);
    if (membership.role !== 'owner') {
      throw new ForbiddenException('Only the lobby owner can create channels');
    }
    const channel = await this.prisma.channel.create({
      data: { type: 'text', serverId, name },
    });
    return {
      id: channel.id,
      type: 'text' as const,
      serverId: channel.serverId,
      name: channel.name,
    };
  }

  async assertMember(
    userId: string,
    serverId: string,
  ): Promise<{ role: string }> {
    const membership = await this.prisma.serverMember.findUnique({
      where: { serverId_userId: { serverId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException('Not a member of this lobby');
    }
    return membership;
  }

  private toDto(server: {
    id: string;
    name: string;
    inviteCode: string;
    ownerId: string;
  }): Server {
    return {
      id: server.id,
      name: server.name,
      inviteCode: server.inviteCode,
      ownerId: server.ownerId,
    };
  }
}
