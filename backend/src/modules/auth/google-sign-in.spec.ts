import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  createGoogleStrategy,
  GoogleStrategy,
  missingGoogleVars,
} from './google.strategy';

const INVITE = 'a'.repeat(43); // an invite link token (43 base64url characters)

const googleData = {
  providerId: 'google-123',
  email: 'mia@example.com',
  firstName: 'Mia',
  lastName: 'Martin',
  avatarUrl: null,
};

const config = (values: Record<string, string | undefined>) =>
  ({
    get: (key: string, fallback?: string) => values[key] ?? fallback,
    getOrThrow: (key: string) => {
      if (values[key] === undefined) throw new Error(`${key} missing`);
      return values[key];
    },
  }) as unknown as ConfigService;

const allGoogleVars = {
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:4000/auth/google/callback',
};

describe('Google sign-in', () => {
  const usersService = {
    findByProviderId: jest.fn(),
    findByEmail: jest.fn(),
    linkGoogle: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
  };
  const workspacesService = {
    createPersonal: jest.fn(),
    acceptInvite: jest.fn(),
  };
  // A real JwtService: the state is really signed and verified
  const jwtService = new JwtService({
    secret: 'test-secret',
    signOptions: { expiresIn: '7d' },
  });
  let authService: AuthService;

  beforeEach(() => {
    jest.resetAllMocks();
    usersService.create.mockImplementation((data: Partial<User>) =>
      Promise.resolve({ ...data, id: 'new-user' } as User),
    );
    authService = new AuthService(
      usersService as unknown as UsersService,
      jwtService,
      workspacesService as unknown as WorkspacesService,
    );
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('configuration', () => {
    it('is disabled when a variable is missing, and says which (names only)', () => {
      const warn = jest.fn();
      const strategy = createGoogleStrategy(
        config({ GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: '  ' }),
        authService,
        { warn, log: jest.fn() } as unknown as Logger,
      );

      expect(strategy).toBeNull();
      expect(warn).toHaveBeenCalledWith(
        'Google SSO disabled: missing GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL',
      );
      expect(missingGoogleVars(config({}))).toEqual([
        'GOOGLE_CLIENT_ID',
        'GOOGLE_CLIENT_SECRET',
        'GOOGLE_CALLBACK_URL',
      ]);
    });

    it('is enabled when every variable is set', () => {
      const log = jest.fn();
      const strategy = createGoogleStrategy(
        config(allGoogleVars),
        authService,
        { warn: jest.fn(), log } as unknown as Logger,
      );

      expect(strategy).toBeInstanceOf(GoogleStrategy);
      expect(log).toHaveBeenCalledWith('Google SSO enabled');
    });

    it('GET /auth/providers tells the frontend whether to show the button', () => {
      const controller = (values: Record<string, string | undefined>) =>
        new AuthController(authService, config(values));

      expect(controller({}).providers()).toEqual({ google: false });
      expect(controller(allGoogleVars).providers()).toEqual({ google: true });
    });
  });

  describe('accounts', () => {
    it('links Google to an existing email/password account instead of creating a duplicate', async () => {
      const existing = { id: 'local-user', email: googleData.email } as User;
      usersService.findByProviderId.mockResolvedValue(null);
      usersService.findByEmail.mockResolvedValue(existing);
      usersService.linkGoogle.mockResolvedValue(existing);

      const user = await authService.validateGoogleUser(googleData);

      expect(user).toBe(existing);
      expect(usersService.linkGoogle).toHaveBeenCalledWith(
        existing,
        'google-123',
        null,
      );
      expect(usersService.create).not.toHaveBeenCalled();
      expect(workspacesService.createPersonal).not.toHaveBeenCalled();
    });

    it('signs in a known Google account as is', async () => {
      const known = { id: 'google-user' } as User;
      usersService.findByProviderId.mockResolvedValue(known);

      await expect(authService.validateGoogleUser(googleData)).resolves.toBe(
        known,
      );
      expect(usersService.create).not.toHaveBeenCalled();
    });

    it('gives a new Google user a personal workspace (like an email sign-up)', async () => {
      usersService.findByProviderId.mockResolvedValue(null);
      usersService.findByEmail.mockResolvedValue(null);

      const user = await authService.validateGoogleUser(googleData);

      expect(usersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'mia@example.com',
          password: null,
          provider: 'google',
          providerId: 'google-123',
        }),
      );
      expect(workspacesService.createPersonal).toHaveBeenCalledWith(user);
      expect(workspacesService.acceptInvite).not.toHaveBeenCalled();
    });

    it('with an invite: joins the invited workspace, without a personal workspace', async () => {
      usersService.findByProviderId.mockResolvedValue(null);
      usersService.findByEmail.mockResolvedValue(null);
      workspacesService.acceptInvite.mockResolvedValue({
        workspaceId: 'invited-ws',
        role: 'member',
      });

      const user = await authService.validateGoogleUser(googleData, INVITE);

      expect(workspacesService.acceptInvite).toHaveBeenCalledWith(INVITE, user);
      expect(workspacesService.createPersonal).not.toHaveBeenCalled();
      expect(user.joinedWorkspaceId).toBe('invited-ws');
    });

    it('with an unusable invite (expired, other email…): falls back to a personal workspace', async () => {
      usersService.findByProviderId.mockResolvedValue(null);
      usersService.findByEmail.mockResolvedValue(null);
      workspacesService.acceptInvite.mockRejectedValue(
        new Error('This invite link has expired.'),
      );

      const user = await authService.validateGoogleUser(googleData, INVITE);

      expect(workspacesService.createPersonal).toHaveBeenCalledWith(user);
    });
  });

  describe('OAuth state', () => {
    it('keeps the invite token through the redirect', async () => {
      const state = await authService.createGoogleState(INVITE);

      await expect(authService.readGoogleState(state)).resolves.toEqual({
        invite: INVITE,
      });
    });

    it('carries no invite when none (or a malformed one) was given', async () => {
      for (const invite of [undefined, '', 'bad token!', ['x']]) {
        const state = await authService.createGoogleState(invite);
        await expect(authService.readGoogleState(state)).resolves.toEqual({
          invite: null,
        });
      }
    });

    it('ignores a missing, forged or foreign state', async () => {
      const forged = await new JwtService({ secret: 'other' }).signAsync(
        { invite: INVITE },
        { audience: 'google-oauth-state' },
      );
      // An access token is not a state (no audience)
      const accessToken = await jwtService.signAsync({
        sub: 'user',
        invite: INVITE,
      });

      for (const state of [undefined, '', 'not-a-jwt', forged, accessToken]) {
        await expect(authService.readGoogleState(state)).resolves.toEqual({
          invite: null,
        });
      }
    });

    it('a state can never be used as a session token', async () => {
      const state = await authService.createGoogleState(INVITE);
      usersService.findById.mockResolvedValue({ id: 'someone' });

      await expect(authService.verifyAccessToken(state)).resolves.toBeNull();
      expect(usersService.findById).not.toHaveBeenCalled();
    });
  });

  describe('callback redirect', () => {
    const controller = () =>
      new AuthController(
        authService,
        config({ ...allGoogleVars, FRONTEND_URL: 'http://localhost:3000' }),
      );
    const response = () => {
      const res = { redirect: jest.fn() };
      return res as unknown as Response & { redirect: jest.Mock };
    };

    it('sends the user back to the invite page when the sign-in started there', async () => {
      const res = response();
      const state = await authService.createGoogleState(INVITE);

      await controller().googleCallback(
        {
          user: { id: 'u', email: 'mia@example.com' },
          query: { state },
        } as unknown as Request,
        res,
      );

      const url = new URL(res.redirect.mock.calls[0][0] as string);
      expect(url.pathname).toBe('/auth/callback');
      expect(url.searchParams.get('token')).toBeTruthy();
      expect(url.searchParams.get('next')).toBe(`/invite/${INVITE}`);
    });

    it('a new account that joined the workspace goes straight into it, not back to its used invite', async () => {
      const res = response();
      const state = await authService.createGoogleState(INVITE);

      await controller().googleCallback(
        {
          user: {
            id: 'u',
            email: 'mia@example.com',
            joinedWorkspaceId: 'invited-ws',
          },
          query: { state },
        } as unknown as Request,
        res,
      );

      const url = new URL(res.redirect.mock.calls[0][0] as string);
      expect(url.pathname).toBe('/auth/callback');
      expect(url.searchParams.get('joined')).toBe('invited-ws');
      expect(url.searchParams.has('next')).toBe(false);
    });

    it('without an invite: no next (the frontend opens /dashboard)', async () => {
      const res = response();

      await controller().googleCallback(
        {
          user: { id: 'u', email: 'mia@example.com' },
          query: {},
        } as unknown as Request,
        res,
      );

      const url = new URL(res.redirect.mock.calls[0][0] as string);
      expect(url.searchParams.has('next')).toBe(false);
    });

    it('the user cancelled on Google → /login?error=google_cancelled', async () => {
      const res = response();

      await controller().googleCallback(
        { user: null, query: { error: 'access_denied' } } as unknown as Request,
        res,
      );

      expect(res.redirect).toHaveBeenCalledWith(
        'http://localhost:3000/login?error=google_cancelled',
      );
    });

    it('any other failure → /login?error=google_failed', async () => {
      const res = response();

      await controller().googleCallback(
        { user: null, query: {} } as unknown as Request,
        res,
      );

      expect(res.redirect).toHaveBeenCalledWith(
        'http://localhost:3000/login?error=google_failed',
      );
    });
  });
});
