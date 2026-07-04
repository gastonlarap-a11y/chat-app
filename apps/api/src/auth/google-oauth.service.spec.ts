import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { Env } from '../config/env';
import {
  GoogleOauthService,
  type OauthFlowState,
} from './google-oauth.service';

const ENV: Partial<Env> = {
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  GOOGLE_REDIRECT_URI: 'http://localhost:5173/api/auth/google/callback',
};

function makeService(env: Partial<Env> = ENV) {
  const config = {
    get: (key: keyof Env) => env[key],
  } as unknown as ConfigService<Env, true>;
  return new GoogleOauthService(config);
}

function b64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function makeIdToken(claims: Record<string, unknown>): string {
  return `${b64url({ alg: 'RS256' })}.${b64url(claims)}.signature`;
}

function validClaims(nonce: string): Record<string, unknown> {
  return {
    iss: 'https://accounts.google.com',
    aud: 'client-id',
    nonce,
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: 'google-sub-1',
    email: 'alice@gmail.com',
    name: 'Alice',
    picture: 'https://lh3.googleusercontent.com/a.png',
  };
}

// Return type inferred from the fetch signature so mock.calls stays fully typed.
function mockTokenResponse(body: unknown, status = 200) {
  return jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response);
}

describe('GoogleOauthService', () => {
  afterEach(() => jest.restoreAllMocks());

  describe('createFlow', () => {
    it('throws 503 when credentials are not configured', () => {
      const service = makeService({ ...ENV, GOOGLE_CLIENT_ID: '' });
      expect(() => service.createFlow()).toThrow(ServiceUnavailableException);
    });

    it('builds an S256 PKCE authorization url with state and nonce', () => {
      const { url, flow } = makeService().createFlow();
      const params = new URL(url).searchParams;
      expect(
        url.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'),
      ).toBe(true);
      expect(params.get('client_id')).toBe('client-id');
      expect(params.get('response_type')).toBe('code');
      expect(params.get('scope')).toBe('openid email profile');
      expect(params.get('state')).toBe(flow.state);
      expect(params.get('nonce')).toBe(flow.nonce);
      expect(params.get('code_challenge_method')).toBe('S256');
      const expectedChallenge = createHash('sha256')
        .update(flow.verifier)
        .digest('base64url');
      expect(params.get('code_challenge')).toBe(expectedChallenge);
    });
  });

  describe('exchangeCode', () => {
    const flow: OauthFlowState = { state: 's', nonce: 'n', verifier: 'v' };

    it('sends the code, secret and PKCE verifier, and extracts the profile', async () => {
      const spy = mockTokenResponse({
        id_token: makeIdToken(validClaims('n')),
      });
      const profile = await makeService().exchangeCode('the-code', flow);

      expect(profile).toEqual({
        sub: 'google-sub-1',
        email: 'alice@gmail.com',
        name: 'Alice',
        picture: 'https://lh3.googleusercontent.com/a.png',
      });
      const body = spy.mock.calls[0][1]?.body as URLSearchParams;
      expect(body.get('code')).toBe('the-code');
      expect(body.get('code_verifier')).toBe('v');
      expect(body.get('grant_type')).toBe('authorization_code');
    });

    it.each([
      ['non-ok response', () => mockTokenResponse({}, 400)],
      ['missing id_token', () => mockTokenResponse({})],
      [
        'issuer mismatch',
        () =>
          mockTokenResponse({
            id_token: makeIdToken({
              ...validClaims('n'),
              iss: 'https://evil.example',
            }),
          }),
      ],
      [
        'audience mismatch',
        () =>
          mockTokenResponse({
            id_token: makeIdToken({ ...validClaims('n'), aud: 'other-client' }),
          }),
      ],
      [
        'nonce mismatch',
        () =>
          mockTokenResponse({
            id_token: makeIdToken(validClaims('different')),
          }),
      ],
      [
        'expired token',
        () =>
          mockTokenResponse({
            id_token: makeIdToken({
              ...validClaims('n'),
              exp: Math.floor(Date.now() / 1000) - 10,
            }),
          }),
      ],
    ])('rejects on %s', async (_name, arrange) => {
      arrange();
      await expect(
        makeService().exchangeCode('code', flow),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
