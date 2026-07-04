import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../config/env';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import type { SessionPayload } from './auth.types';

const TEST_SECRET = 'test-secret-that-is-32-chars-min!!';

function makeConfig(env: Partial<Env>): ConfigService<Env, true> {
  return {
    get: (key: keyof Env) => env[key],
  } as unknown as ConfigService<Env, true>;
}

function makePrisma() {
  return {
    user: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
    },
  };
}

interface UserUpsertArgs {
  where: { provider_providerId: { provider: string; providerId: string } };
  create: { username: string };
}

/** jest.fn() call args are untyped; cast to the Prisma arg shape the assertions need. */
function upsertArgs(
  prisma: ReturnType<typeof makePrisma>,
  call: number,
): UserUpsertArgs {
  const calls = prisma.user.upsert.mock.calls as UserUpsertArgs[][];
  return calls[call][0];
}

function makeService(env: Partial<Env>, prisma = makePrisma()) {
  const jwt = new JwtService({
    secret: TEST_SECRET,
    signOptions: { expiresIn: '7d' },
  });
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt,
    makeConfig(env),
  );
  return { service, prisma, jwt };
}

describe('AuthService', () => {
  describe('upsertGoogleUser', () => {
    it('prefers the profile name, falls back to email local-part, then sub suffix', async () => {
      const { service, prisma } = makeService({ NODE_ENV: 'development' });
      prisma.user.upsert.mockResolvedValue({ id: 'u1' });

      await service.upsertGoogleUser({
        sub: '123456789',
        name: 'Alice P',
        email: 'alice@x.com',
      });
      expect(upsertArgs(prisma, 0).create.username).toBe('Alice P');

      await service.upsertGoogleUser({
        sub: '123456789',
        email: 'alice@x.com',
      });
      expect(upsertArgs(prisma, 1).create.username).toBe('alice');

      await service.upsertGoogleUser({ sub: '123456789' });
      expect(upsertArgs(prisma, 2).create.username).toBe('player-456789');
    });

    it('caps usernames at 50 chars and keys on (google, sub)', async () => {
      const { service, prisma } = makeService({ NODE_ENV: 'development' });
      prisma.user.upsert.mockResolvedValue({ id: 'u1' });

      await service.upsertGoogleUser({ sub: 'abc', name: 'x'.repeat(80) });
      const args = upsertArgs(prisma, 0);
      expect(args.create.username).toHaveLength(50);
      expect(args.where.provider_providerId).toEqual({
        provider: 'google',
        providerId: 'abc',
      });
    });
  });

  describe('devLogin', () => {
    it('is forbidden outside development', async () => {
      const { service } = makeService({ NODE_ENV: 'production' });
      await expect(service.devLogin('alice')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('upserts a dev-provider user in development', async () => {
      const { service, prisma } = makeService({ NODE_ENV: 'development' });
      prisma.user.upsert.mockResolvedValue({ id: 'u-dev' });
      await expect(service.devLogin('alice')).resolves.toEqual({ id: 'u-dev' });
      expect(upsertArgs(prisma, 0).where.provider_providerId).toEqual({
        provider: 'dev',
        providerId: 'dev-alice',
      });
    });
  });

  describe('sessions', () => {
    it('issues a JWT whose sub is the user id', () => {
      const { service, jwt } = makeService({ NODE_ENV: 'development' });
      const token = service.issueSession('user-42');
      expect(jwt.verify<SessionPayload>(token).sub).toBe('user-42');
    });

    it('getMe maps public fields and rejects vanished users', async () => {
      const { service, prisma } = makeService({ NODE_ENV: 'development' });
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        username: 'alice',
        avatarUrl: null,
        email: 'private@x.com',
      });
      await expect(service.getMe('u1')).resolves.toEqual({
        id: 'u1',
        username: 'alice',
        avatarUrl: null,
      });

      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.getMe('ghost')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});
