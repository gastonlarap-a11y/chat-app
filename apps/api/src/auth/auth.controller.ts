import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import {
  DevLoginInputSchema,
  type DevLoginInput,
  type PublicUser,
} from '@chat-app/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { Env } from '../config/env';
import {
  OAUTH_FLOW_COOKIE,
  OAUTH_FLOW_TTL,
  SESSION_COOKIE,
} from './auth.constants';
import { AuthService } from './auth.service';
import type { AuthUser } from './auth.types';
import { CurrentUser } from './current-user.decorator';
import {
  GoogleOauthService,
  type OauthFlowState,
} from './google-oauth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly google: GoogleOauthService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get('google')
  startGoogleFlow(@Res() res: Response): void {
    const { url, flow } = this.google.createFlow();
    // Flow state (state/nonce/PKCE verifier) travels in a short-lived signed cookie —
    // stateless CSRF protection, nothing stored server-side.
    res.cookie(
      OAUTH_FLOW_COOKIE,
      this.jwt.sign(flow, { expiresIn: OAUTH_FLOW_TTL }),
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: this.isProd(),
        maxAge: 10 * 60 * 1000,
        path: '/api/auth',
      },
    );
    res.redirect(url);
  }

  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const webOrigin = this.config.get('WEB_ORIGIN', { infer: true });
    try {
      const flowToken = (req.cookies as Record<string, string>)[
        OAUTH_FLOW_COOKIE
      ];
      const flow = this.jwt.verify<OauthFlowState>(flowToken);
      if (!code || !state || state !== flow.state) {
        throw new Error('state mismatch');
      }
      const profile = await this.google.exchangeCode(code, flow);
      const user = await this.auth.upsertGoogleUser(profile);
      this.setSessionCookie(res, user.id);
      res.clearCookie(OAUTH_FLOW_COOKIE, { path: '/api/auth' });
      res.redirect(webOrigin);
    } catch {
      // Never surface exchange internals to the browser; land on login with a flag.
      res.redirect(`${webOrigin}/login?error=oauth`);
    }
  }

  @Post('dev-login')
  async devLogin(
    @Body(new ZodValidationPipe(DevLoginInputSchema)) input: DevLoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicUser> {
    const user = await this.auth.devLogin(input.username);
    this.setSessionCookie(res, user.id);
    return this.auth.getMe(user.id);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser): Promise<PublicUser> {
    return this.auth.getMe(user.userId);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  private setSessionCookie(res: Response, userId: string): void {
    res.cookie(SESSION_COOKIE, this.auth.issueSession(userId), {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isProd(),
      maxAge: SESSION_MAX_AGE_MS,
      path: '/',
    });
  }

  private isProd(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) === 'production';
  }
}
