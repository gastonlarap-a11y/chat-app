import { describe, expect, it } from 'vitest';
import {
  ChannelSchema,
  CreateChannelInputSchema,
  CreateServerInputSchema,
  DevLoginInputSchema,
  MemberSchema,
  MessageAckSchema,
  MessageSchema,
  MessagesPageSchema,
  PresenceStatusSchema,
  PresenceUpdateInputSchema,
  PublicUserSchema,
  SendMessageInputSchema,
} from './index.js';

const user = { id: 'u1', username: 'alice', avatarUrl: null };

describe('auth contracts', () => {
  it('accepts every presence status', () => {
    for (const status of ['online', 'playing', 'away', 'lfg', 'offline']) {
      expect(PresenceStatusSchema.parse(status)).toBe(status);
    }
  });

  it('rejects unknown presence status', () => {
    expect(PresenceStatusSchema.safeParse('busy').success).toBe(false);
  });

  it('validates a public user with null or URL avatar', () => {
    expect(PublicUserSchema.parse(user)).toEqual(user);
    expect(
      PublicUserSchema.parse({ ...user, avatarUrl: 'https://cdn.x/a.png' })
        .avatarUrl,
    ).toBe('https://cdn.x/a.png');
    expect(
      PublicUserSchema.safeParse({ ...user, avatarUrl: 'not-a-url' }).success,
    ).toBe(false);
  });

  it('trims and bounds dev-login usernames', () => {
    expect(DevLoginInputSchema.parse({ username: '  bob  ' }).username).toBe(
      'bob',
    );
    expect(DevLoginInputSchema.safeParse({ username: 'b' }).success).toBe(false);
  });
});

describe('chat contracts', () => {
  it('accepts text and dm channels', () => {
    expect(
      ChannelSchema.parse({ id: 'c1', type: 'text', serverId: 's1', name: 'general' })
        .type,
    ).toBe('text');
    expect(
      ChannelSchema.parse({ id: 'c2', type: 'dm', serverId: null, name: null }).type,
    ).toBe('dm');
    expect(
      ChannelSchema.safeParse({ id: 'c3', type: 'voice', serverId: null, name: null })
        .success,
    ).toBe(false);
  });

  it('enforces kebab-case channel names', () => {
    expect(CreateChannelInputSchema.parse({ name: 'looking-4-group' }).name).toBe(
      'looking-4-group',
    );
    expect(CreateChannelInputSchema.safeParse({ name: 'General Chat' }).success).toBe(
      false,
    );
  });

  it('bounds server names', () => {
    expect(CreateServerInputSchema.safeParse({ name: '' }).success).toBe(false);
    expect(
      CreateServerInputSchema.safeParse({ name: 'x'.repeat(101) }).success,
    ).toBe(false);
  });

  it('members carry a presence snapshot', () => {
    const member = { user, role: 'owner', presence: 'lfg' };
    expect(MemberSchema.parse(member).presence).toBe('lfg');
  });
});

describe('message contracts', () => {
  const message = {
    id: '42',
    channelId: 'c1',
    author: user,
    content: 'gg wp',
    createdAt: '2026-07-04T12:00:00.000Z',
  };

  it('validates a message and a page', () => {
    expect(MessageSchema.parse(message).id).toBe('42');
    const page = MessagesPageSchema.parse({ items: [message], nextCursor: '41' });
    expect(page.nextCursor).toBe('41');
    expect(
      MessagesPageSchema.parse({ items: [], nextCursor: null }).nextCursor,
    ).toBeNull();
  });

  it('rejects empty and oversized content on send', () => {
    const valid = { channelId: 'c1', content: 'hi', nonce: 'n1' };
    expect(SendMessageInputSchema.parse(valid).content).toBe('hi');
    expect(
      SendMessageInputSchema.safeParse({ ...valid, content: '   ' }).success,
    ).toBe(false);
    expect(
      SendMessageInputSchema.safeParse({ ...valid, content: 'x'.repeat(2001) })
        .success,
    ).toBe(false);
    expect(SendMessageInputSchema.safeParse({ ...valid, nonce: '' }).success).toBe(
      false,
    );
  });

  it('acks are a discriminated union on ok', () => {
    expect(MessageAckSchema.parse({ ok: true, message }).ok).toBe(true);
    expect(MessageAckSchema.parse({ ok: false, error: 'not a member' }).ok).toBe(
      false,
    );
    expect(MessageAckSchema.safeParse({ ok: true }).success).toBe(false);
  });
});

describe('realtime contracts', () => {
  it('clients can never claim offline', () => {
    expect(PresenceUpdateInputSchema.parse({ status: 'lfg' }).status).toBe('lfg');
    expect(PresenceUpdateInputSchema.safeParse({ status: 'offline' }).success).toBe(
      false,
    );
  });
});
