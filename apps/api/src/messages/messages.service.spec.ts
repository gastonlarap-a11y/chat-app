import { BadRequestException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { ChatService } from '../chat/chat.service';
import type { PrismaService } from '../prisma/prisma.service';
import { MESSAGE_CREATED } from '../realtime/domain-events';
import { MessagesService } from './messages.service';

interface FindManyArgs {
  take: number;
  cursor?: { id: bigint };
  skip?: number;
}

const author = { id: 'u1', username: 'alice', avatarUrl: null };

function row(id: number) {
  return {
    id: BigInt(id),
    channelId: 'c1',
    content: `msg ${id}`,
    createdAt: new Date('2026-07-04T00:00:00.000Z'),
    author,
  };
}

function makeMocks() {
  const prisma = {
    message: { findMany: jest.fn(), create: jest.fn() },
  };
  const chat = { assertChannelAccess: jest.fn().mockResolvedValue(undefined) };
  const emit = jest.fn();
  const service = new MessagesService(
    prisma as unknown as PrismaService,
    chat as unknown as ChatService,
    { emit } as unknown as EventEmitter2,
  );
  return { service, prisma, chat, emit };
}

describe('MessagesService', () => {
  describe('getPage', () => {
    it('authorizes, returns newest-first items and a cursor when more exist', async () => {
      const { service, prisma, chat } = makeMocks();
      // 3 rows returned for take=2+1 → next page exists.
      prisma.message.findMany.mockResolvedValue([row(50), row(49), row(48)]);

      const page = await service.getPage('u1', 'c1', undefined, 2);

      expect(chat.assertChannelAccess).toHaveBeenCalledWith('u1', 'c1');
      expect(page.items.map((m) => m.id)).toEqual(['50', '49']);
      expect(page.nextCursor).toBe('49');
      const args = (
        prisma.message.findMany.mock.calls as FindManyArgs[][]
      )[0][0];
      expect(args.take).toBe(3);
      expect(args.cursor).toBeUndefined();
    });

    it('returns null cursor on the last page and BigInt ids as strings', async () => {
      const { service, prisma } = makeMocks();
      prisma.message.findMany.mockResolvedValue([row(2), row(1)]);

      const page = await service.getPage('u1', 'c1', '3', 50);

      expect(page.nextCursor).toBeNull();
      expect(page.items[0]).toEqual({
        id: '2',
        channelId: 'c1',
        author,
        content: 'msg 2',
        createdAt: '2026-07-04T00:00:00.000Z',
      });
      const args = (
        prisma.message.findMany.mock.calls as FindManyArgs[][]
      )[0][0];
      expect(args.cursor).toEqual({ id: BigInt(3) });
      expect(args.skip).toBe(1);
    });

    it('rejects malformed cursors and caps the page size at 100', async () => {
      const { service, prisma } = makeMocks();
      await expect(
        service.getPage('u1', 'c1', 'not-a-number'),
      ).rejects.toBeInstanceOf(BadRequestException);

      prisma.message.findMany.mockResolvedValue([]);
      await service.getPage('u1', 'c1', undefined, 5000);
      const args = (
        prisma.message.findMany.mock.calls as FindManyArgs[][]
      )[0][0];
      expect(args.take).toBe(101);
    });
  });

  describe('send', () => {
    it('persists, emits message.created with the nonce echoed, and returns the dto', async () => {
      const { service, prisma, emit } = makeMocks();
      prisma.message.create.mockResolvedValue(row(7));

      const message = await service.send('u1', {
        channelId: 'c1',
        content: 'msg 7',
        nonce: 'n-42',
      });

      expect(message).toEqual({
        id: '7',
        channelId: 'c1',
        author,
        content: 'msg 7',
        createdAt: '2026-07-04T00:00:00.000Z',
        nonce: 'n-42',
      });
      expect(emit).toHaveBeenCalledWith(MESSAGE_CREATED, message);
    });

    it('refuses to send into channels the user cannot access', async () => {
      const { service, chat, emit } = makeMocks();
      chat.assertChannelAccess.mockRejectedValue(new Error('forbidden'));
      await expect(
        service.send('intruder', { channelId: 'c1', content: 'x', nonce: 'n' }),
      ).rejects.toThrow('forbidden');
      expect(emit).not.toHaveBeenCalled();
    });
  });
});
