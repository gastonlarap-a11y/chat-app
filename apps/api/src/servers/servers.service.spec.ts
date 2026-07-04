import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { PresenceService } from '../presence/presence.service';
import type { PrismaService } from '../prisma/prisma.service';
import { MEMBER_JOINED } from '../realtime/domain-events';
import { ServersService } from './servers.service';

interface ServerCreateArgs {
  data: {
    name: string;
    inviteCode: string;
    members: { create: { userId: string; role: string }[] };
    channels: { create: { type: string; name: string }[] };
  };
}

function makeMocks() {
  const prisma = {
    server: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    serverMember: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    channel: { findMany: jest.fn(), create: jest.fn() },
  };
  const presence = { getStatus: jest.fn().mockReturnValue('online') };
  const emit = jest.fn();
  const service = new ServersService(
    prisma as unknown as PrismaService,
    presence as unknown as PresenceService,
    { emit } as unknown as EventEmitter2,
  );
  return { service, prisma, presence, emit };
}

const dbServer = {
  id: 's1',
  name: 'HQ',
  inviteCode: 'abcd1234',
  ownerId: 'owner-1',
};

describe('ServersService', () => {
  describe('create', () => {
    it('creates the lobby with owner membership and a default #general', async () => {
      const { service, prisma } = makeMocks();
      prisma.server.create.mockResolvedValue(dbServer);

      const result = await service.create('owner-1', 'HQ');

      expect(result).toEqual(dbServer);
      // jest.fn() args are untyped; cast to the create shape under assertion.
      const calls = prisma.server.create.mock.calls as ServerCreateArgs[][];
      const args = calls[0][0];
      expect(args.data.inviteCode).toMatch(/^[0-9a-f]{8}$/);
      expect(args.data.members.create).toEqual([
        { userId: 'owner-1', role: 'owner' },
      ]);
      expect(args.data.channels.create).toEqual([
        { type: 'text', name: 'general' },
      ]);
    });

    it('retries invite-code collisions up to 3 attempts', async () => {
      const { service, prisma } = makeMocks();
      prisma.server.create
        .mockRejectedValueOnce(new Error('unique constraint'))
        .mockResolvedValueOnce(dbServer);

      await expect(service.create('owner-1', 'HQ')).resolves.toEqual(dbServer);
      expect(prisma.server.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('join', () => {
    it('404s on an invalid invite code', async () => {
      const { service, prisma } = makeMocks();
      prisma.server.findUnique.mockResolvedValue(null);
      await expect(service.join('u1', 'nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s when already a member', async () => {
      const { service, prisma } = makeMocks();
      prisma.server.findUnique.mockResolvedValue(dbServer);
      prisma.serverMember.findUnique.mockResolvedValue({ role: 'member' });
      await expect(service.join('u1', 'abcd1234')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('creates the membership and emits member.joined with a presence snapshot', async () => {
      const { service, prisma, emit } = makeMocks();
      prisma.server.findUnique.mockResolvedValue(dbServer);
      prisma.serverMember.findUnique.mockResolvedValue(null);
      prisma.serverMember.create.mockResolvedValue({
        user: { id: 'u1', username: 'bob', avatarUrl: null },
      });

      await service.join('u1', 'abcd1234');

      expect(emit).toHaveBeenCalledWith(MEMBER_JOINED, {
        serverId: 's1',
        member: {
          user: { id: 'u1', username: 'bob', avatarUrl: null },
          role: 'member',
          presence: 'online',
        },
      });
    });
  });

  describe('membership guards', () => {
    it('getMembers rejects non-members', async () => {
      const { service, prisma } = makeMocks();
      prisma.serverMember.findUnique.mockResolvedValue(null);
      await expect(service.getMembers('intruder', 's1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('getMembers maps role and live presence per member', async () => {
      const { service, prisma, presence } = makeMocks();
      prisma.serverMember.findUnique.mockResolvedValue({ role: 'member' });
      prisma.serverMember.findMany.mockResolvedValue([
        {
          userId: 'u1',
          role: 'owner',
          user: { id: 'u1', username: 'alice', avatarUrl: null },
        },
        {
          userId: 'u2',
          role: 'member',
          user: { id: 'u2', username: 'bob', avatarUrl: null },
        },
      ]);
      presence.getStatus.mockImplementation((id: string) =>
        id === 'u1' ? 'lfg' : 'offline',
      );

      const members = await service.getMembers('u2', 's1');
      expect(members).toEqual([
        {
          user: { id: 'u1', username: 'alice', avatarUrl: null },
          role: 'owner',
          presence: 'lfg',
        },
        {
          user: { id: 'u2', username: 'bob', avatarUrl: null },
          role: 'member',
          presence: 'offline',
        },
      ]);
    });

    it('createChannel is owner-only', async () => {
      const { service, prisma } = makeMocks();
      prisma.serverMember.findUnique.mockResolvedValue({ role: 'member' });
      await expect(
        service.createChannel('u2', 's1', 'lfg'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
