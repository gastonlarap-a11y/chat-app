import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import type { Env } from '../config/env';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** Random values minted at /auth/google, carried in a short-lived signed cookie. */
export interface OauthFlowState {
  state: string;
  nonce: string;
  verifier: string;
}

export interface GoogleProfile {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
}

interface IdTokenClaims {
  iss?: string;
  aud?: string;
  exp?: number;
  nonce?: string;
  sub?: string;
  email?: string;
  name?: string;
  picture?: string;
}

/**
 * OAuth2 authorization-code flow with PKCE (S256) against Google, implemented
 * directly over fetch — confidential client, secret sent at token exchange only.
 */
@Injectable()
export class GoogleOauthService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  isConfigured(): boolean {
    return (
      this.config.get('GOOGLE_CLIENT_ID', { infer: true }) !== '' &&
      this.config.get('GOOGLE_CLIENT_SECRET', { infer: true }) !== ''
    );
  }

  createFlow(): { url: string; flow: OauthFlowState } {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Google OAuth is not configured (set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)',
      );
    }
    const state = randomBytes(16).toString('base64url');
    const nonce = randomBytes(16).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');

    const params = new URLSearchParams({
      client_id: this.config.get('GOOGLE_CLIENT_ID', { infer: true }),
      redirect_uri: this.config.get('GOOGLE_REDIRECT_URI', { infer: true }),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return {
      url: `${GOOGLE_AUTH_URL}?${params.toString()}`,
      flow: { state, nonce, verifier },
    };
  }

  async exchangeCode(
    code: string,
    flow: OauthFlowState,
  ): Promise<GoogleProfile> {
    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.config.get('GOOGLE_CLIENT_ID', { infer: true }),
        client_secret: this.config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
        grant_type: 'authorization_code',
        redirect_uri: this.config.get('GOOGLE_REDIRECT_URI', { infer: true }),
        code_verifier: flow.verifier,
      }),
    });
    if (!response.ok) {
      throw new UnauthorizedException(
        `Google token exchange failed (${response.status})`,
      );
    }
    const body = (await response.json()) as { id_token?: string };
    if (!body.id_token) {
      throw new UnauthorizedException('Google response missing id_token');
    }
    return this.validateIdToken(body.id_token, flow.nonce);
  }

  /**
   * The id_token arrives straight from Google's token endpoint over TLS, so a JWKS
   * signature check is not required (OIDC Core §3.1.3.7) — claims are still validated.
   */
  private validateIdToken(
    idToken: string,
    expectedNonce: string,
  ): GoogleProfile {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Malformed id_token');
    }
    let claims: IdTokenClaims;
    try {
      claims = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf8'),
      ) as IdTokenClaims;
    } catch {
      throw new UnauthorizedException('Unparseable id_token payload');
    }
    if (!claims.iss || !GOOGLE_ISSUERS.includes(claims.iss)) {
      throw new UnauthorizedException('id_token issuer mismatch');
    }
    if (claims.aud !== this.config.get('GOOGLE_CLIENT_ID', { infer: true })) {
      throw new UnauthorizedException('id_token audience mismatch');
    }
    if (claims.nonce !== expectedNonce) {
      throw new UnauthorizedException('id_token nonce mismatch');
    }
    if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) {
      throw new UnauthorizedException('id_token expired');
    }
    if (typeof claims.sub !== 'string' || claims.sub === '') {
      throw new UnauthorizedException('id_token missing sub');
    }
    return {
      sub: claims.sub,
      email: claims.email,
      name: claims.name,
      picture: claims.picture,
    };
  }
}
