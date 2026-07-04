import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { ChatService, dmKeyFor } from './chat.service';

function makeMocks() {
  const prisma = {
    user: { findUnique: jest.fn() },
    channel: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    dmParticipant: { findUnique: jest.fn() },
    serverMember: { findUnique: jest.fn() },
  };
  const service = new ChatService(prisma as unknown as PrismaService);
  return { service, prisma };
}

describe('dmKeyFor', () => {
  it('is canonical regardless of argument order', () => {
    expect(dmKeyFor('b', 'a')).toBe('a:b');
    expect(dmKeyFor('a', 'b')).toBe('a:b');
  });
});

describe('ChatService', () => {
  describe('openDm', () => {
    it('rejects self-DMs', async () => {
      const { service } = makeMocks();
      await expect(service.openDm('u1', 'u1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('404s for unknown counterparts', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.openDm('u1', 'ghost')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('returns the existing DM instead of duplicating it', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({
        id: 'u2',
        username: 'bob',
        avatarUrl: null,
      });
      prisma.channel.findUnique.mockResolvedValue({ id: 'dm-1' });

      const dm = await service.openDm('u1', 'u2');

      expect(dm).toEqual({
        id: 'dm-1',
        type: 'dm',
        serverId: null,
        name: null,
        other: { id: 'u2', username: 'bob', avatarUrl: null },
      });
      expect(prisma.channel.create).not.toHaveBeenCalled();
    });

    it('creates the DM with both participants when none exists', async () => {
      const { service, prisma } = makeMocks();
      prisma.user.findUnique.mockResolvedValue({
        id: 'u2',
        username: 'bob',
        avatarUrl: null,
      });
      prisma.channel.findUnique.mockResolvedValue(null);
      prisma.channel.create.mockResolvedValue({ id: 'dm-new' });

      const dm = await service.openDm('u1', 'u2');

      expect(dm.id).toBe('dm-new');
      expect(prisma.channel.create).toHaveBeenCalledWith({
        data: {
          type: 'dm',
          dmKey: 'u1:u2',
          participants: { create: [{ userId: 'u1' }, { userId: 'u2' }] },
        },
      });
    });
  });

  describe('assertChannelAccess', () => {
    it('404s when the channel does not exist', async () => {
      const { service, prisma } = makeMocks();
      prisma.channel.findUnique.mockResolvedValue(null);
      await expect(
        service.assertChannelAccess('u1', 'nope'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects DM outsiders and admits participants', async () => {
      const { service, prisma } = makeMocks();
      prisma.channel.findUnique.mockResolvedValue({
        type: 'dm',
        serverId: null,
      });
      prisma.dmParticipant.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.assertChannelAccess('outsider', 'dm-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      prisma.dmParticipant.findUnique.mockResolvedValueOnce({});
      await expect(
        service.assertChannelAccess('u1', 'dm-1'),
      ).resolves.toBeUndefined();
    });

    it('rejects text-channel access for non-members of the lobby', async () => {
      const { service, prisma } = makeMocks();
      prisma.channel.findUnique.mockResolvedValue({
        type: 'text',
        serverId: 's1',
      });
      prisma.serverMember.findUnique.mockResolvedValue(null);
      await expect(
        service.assertChannelAccess('intruder', 'c1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
