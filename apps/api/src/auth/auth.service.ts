import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { PublicUser } from '@chat-app/shared';
import { toPublicUser } from '../common/user.mapper';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import type { GoogleProfile } from './google-oauth.service';
import type { SessionPayload } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async upsertGoogleUser(profile: GoogleProfile): Promise<{ id: string }> {
    const fallback = `player-${profile.sub.slice(-6)}`;
    const username = (
      profile.name ??
      profile.email?.split('@')[0] ??
      fallback
    ).slice(0, 50);
    return this.prisma.user.upsert({
      where: {
        provider_providerId: { provider: 'google', providerId: profile.sub },
      },
      update: {
        email: profile.email ?? null,
        avatarUrl: profile.picture ?? null,
      },
      create: {
        provider: 'google',
        providerId: profile.sub,
        username,
        email: profile.email ?? null,
        avatarUrl: profile.picture ?? null,
      },
    });
  }

  /** Local multi-user testing without Google accounts. Hard-blocked outside development. */
  async devLogin(username: string): Promise<{ id: string }> {
    if (this.config.get('NODE_ENV', { infer: true }) !== 'development') {
      throw new ForbiddenException(
        'dev-login is only available in development',
      );
    }
    return this.prisma.user.upsert({
      where: {
        provider_providerId: { provider: 'dev', providerId: `dev-${username}` },
      },
      update: {},
      create: { provider: 'dev', providerId: `dev-${username}`, username },
    });
  }

  issueSession(userId: string): string {
    const payload: SessionPayload = { sub: userId };
    return this.jwt.sign(payload);
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Session user no longer exists');
    }
    return toPublicUser(user);
  }
}
