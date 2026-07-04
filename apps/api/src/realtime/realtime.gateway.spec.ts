import { JwtService } from '@nestjs/jwt';
import type { ChatService } from '../chat/chat.service';
import type { MessagesService } from '../messages/messages.service';
import type { PresenceService } from '../presence/presence.service';
import type { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE } from '../auth/auth.constants';
import { parseCookieHeader } from './cookie.util';
import { RealtimeGateway } from './realtime.gateway';

const TEST_SECRET = 'test-secret-that-is-32-chars-min!!';

function makeGateway() {
  const jwt = new JwtService({ secret: TEST_SECRET });
  const prisma = {
    serverMember: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const presence = {
    connect: jest.fn(),
    disconnect: jest.fn().mockReturnValue(false),
    update: jest.fn(),
    heartbeat: jest.fn(),
  };
  const chat = { assertChannelAccess: jest.fn().mockResolvedValue(undefined) };
  const messages = { send: jest.fn() };
  const gateway = new RealtimeGateway(
    jwt,
    prisma as unknown as PrismaService,
    presence as unknown as PresenceService,
    chat as unknown as ChatService,
    messages as unknown as MessagesService,
  );
  const emit = jest.fn();
  const socketsJoin = jest.fn();
  const server = {
    to: jest.fn().mockReturnValue({ emit }),
    in: jest.fn().mockReturnValue({ socketsJoin }),
  };
  gateway.server = server as unknown as typeof gateway.server;
  return { gateway, jwt, prisma, presence, chat, messages, server, emit };
}

interface FakeSocket {
  id: string;
  data: { userId?: string };
  handshake: { headers: { cookie?: string } };
  join: jest.Mock;
  leave: jest.Mock;
  disconnect: jest.Mock;
}

function makeSocket(cookie?: string): FakeSocket {
  return {
    id: 'sock-1',
    data: {},
    handshake: { headers: { cookie } },
    join: jest.fn().mockResolvedValue(undefined),
    leave: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn(),
  };
}

type GatewaySocket = Parameters<RealtimeGateway['handleConnection']>[0];
const asSocket = (socket: FakeSocket): GatewaySocket =>
  socket as unknown as GatewaySocket;

describe('parseCookieHeader', () => {
  it('parses multiple cookies and decodes values', () => {
    expect(parseCookieHeader('a=1; chat_session=x%3Dy; b=2')).toEqual({
      a: '1',
      chat_session: 'x=y',
      b: '2',
    });
    expect(parseCookieHeader(undefined)).toEqual({});
  });
});

describe('RealtimeGateway', () => {
  describe('handleConnection', () => {
    it('authenticates via the session cookie and joins user + server rooms', async () => {
      const { gateway, jwt, prisma, presence } = makeGateway();
      prisma.serverMember.findMany.mockResolvedValue([
        { serverId: 's1' },
        { serverId: 's2' },
      ]);
      const token = jwt.sign({ sub: 'u1' });
      const socket = makeSocket(`${SESSION_COOKIE}=${token}`);

      await gateway.handleConnection(asSocket(socket));

      expect(socket.data.userId).toBe('u1');
      expect(socket.join).toHaveBeenCalledWith([
        'user:u1',
        'server:s1',
        'server:s2',
      ]);
      expect(presence.connect).toHaveBeenCalledWith('u1', 'sock-1');
      expect(socket.disconnect).not.toHaveBeenCalled();
    });

    it('drops sockets without a valid session', async () => {
      const { gateway, presence } = makeGateway();
      const socket = makeSocket(`${SESSION_COOKIE}=garbage`);

      await gateway.handleConnection(asSocket(socket));

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(presence.connect).not.toHaveBeenCalled();
    });
  });

  describe('message:send', () => {
    it('acks failures for invalid payloads without touching services', async () => {
      const { gateway, messages } = makeGateway();
      const socket = makeSocket();
      socket.data.userId = 'u1';

      const ack = await gateway.onMessageSend(asSocket(socket), {
        channelId: 'c1',
      });

      expect(ack.ok).toBe(false);
      expect(messages.send).not.toHaveBeenCalled();
    });

    it('sends via the service and acks the persisted message', async () => {
      const { gateway, messages } = makeGateway();
      const persisted = { id: '1', channelId: 'c1' };
      messages.send.mockResolvedValue(persisted);
      const socket = makeSocket();
      socket.data.userId = 'u1';

      const ack = await gateway.onMessageSend(asSocket(socket), {
        channelId: 'c1',
        content: 'hola',
        nonce: 'n1',
      });

      expect(messages.send).toHaveBeenCalledWith('u1', {
        channelId: 'c1',
        content: 'hola',
        nonce: 'n1',
      });
      expect(ack).toEqual({ ok: true, message: persisted });
    });
  });

  describe('channel:join', () => {
    it('authorizes at subscribe time and denies outsiders', async () => {
      const { gateway, chat } = makeGateway();
      chat.assertChannelAccess.mockRejectedValue(new Error('Not a member'));
      const socket = makeSocket();
      socket.data.userId = 'intruder';

      const ack = await gateway.onChannelJoin(asSocket(socket), {
        channelId: 'c1',
      });

      expect(ack).toEqual({ ok: false, error: 'Not a member' });
      expect(socket.join).not.toHaveBeenCalled();
    });
  });

  describe('event fan-out', () => {
    it('broadcasts presence changes only to the cached server rooms', async () => {
      const { gateway, jwt, prisma, server, emit } = makeGateway();
      prisma.serverMember.findMany.mockResolvedValue([{ serverId: 's1' }]);
      const socket = makeSocket(`${SESSION_COOKIE}=${jwt.sign({ sub: 'u1' })}`);
      await gateway.handleConnection(asSocket(socket));

      gateway.onPresenceChanged({ userId: 'u1', status: 'lfg' });

      expect(server.to).toHaveBeenCalledWith(['server:s1']);
      expect(emit).toHaveBeenCalledWith('presence:changed', {
        userId: 'u1',
        status: 'lfg',
      });
    });

    it('stays silent for users with no cached rooms', () => {
      const { gateway, server } = makeGateway();
      gateway.onPresenceChanged({ userId: 'ghost', status: 'online' });
      expect(server.to).not.toHaveBeenCalled();
    });

    it('routes new messages to the channel room', () => {
      const { gateway, server, emit } = makeGateway();
      const message = {
        id: '9',
        channelId: 'c7',
        author: { id: 'u1', username: 'a', avatarUrl: null },
        content: 'x',
        createdAt: new Date().toISOString(),
      };

      gateway.onMessageCreated(message);

      expect(server.to).toHaveBeenCalledWith('channel:c7');
      expect(emit).toHaveBeenCalledWith('message:new', message);
    });
  });
});
