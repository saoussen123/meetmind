import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Profile, Strategy } from 'passport-google-oauth20';
import { User } from '../users/user.entity';
import { AuthService } from './auth.service';

// Everything Google sign-in needs (backend/.env). The redirect URI registered in Google Cloud Console
// must be GOOGLE_CALLBACK_URL exactly, e.g. http://localhost:4000/auth/google/callback
const GOOGLE_VARS = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_CALLBACK_URL',
] as const;

// The names (never the values) of the Google variables that are missing or empty
export function missingGoogleVars(config: ConfigService): string[] {
  return GOOGLE_VARS.filter((name) => !config.get<string>(name)?.trim());
}

// Google SSO is optional: the backend still starts without the Google keys
export function isGoogleEnabled(config: ConfigService): boolean {
  return missingGoogleVars(config).length === 0;
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    config: ConfigService,
    private readonly authService: AuthService,
  ) {
    super({
      clientID: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      callbackURL: config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
      scope: ['email', 'profile'],
      // validate() reads the OAuth "state" (it carries the invite token)
      passReqToCallback: true,
    });
  }

  async validate(
    req: Request,
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<User> {
    const email = profile.emails?.[0]?.value;
    if (!email) {
      throw new UnauthorizedException(
        'Your Google account has no email address',
      );
    }

    const { invite } = await this.authService.readGoogleState(req.query.state);
    return this.authService.validateGoogleUser(
      {
        providerId: profile.id,
        email: email.trim().toLowerCase(),
        firstName: profile.name?.givenName ?? null,
        lastName: profile.name?.familyName ?? null,
        avatarUrl: profile.photos?.[0]?.value ?? null,
      },
      invite,
    );
  }
}

// The GoogleStrategy provider: registered only when every Google variable is set. Logs which ones
// are missing (names only, never values).
export function createGoogleStrategy(
  config: ConfigService,
  authService: AuthService,
  logger = new Logger('AuthModule'),
): GoogleStrategy | null {
  const missing = missingGoogleVars(config);
  if (missing.length > 0) {
    logger.warn(`Google SSO disabled: missing ${missing.join(', ')}`);
    return null;
  }
  logger.log('Google SSO enabled');
  return new GoogleStrategy(config, authService);
}
