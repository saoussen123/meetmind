import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { isGoogleEnabled } from './google.strategy';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  private readonly logger = new Logger(GoogleAuthGuard.name);

  constructor(
    private readonly config: ConfigService,
    private readonly authService: AuthService,
  ) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Without Google keys the strategy is not registered: the controller redirects instead
    if (!isGoogleEnabled(this.config)) {
      return true;
    }
    return super.canActivate(context);
  }

  // GET /auth/google?invite=<token>: the invite token goes to Google and back in a signed "state"
  async getAuthenticateOptions(
    context: ExecutionContext,
  ): Promise<{ state: string } | undefined> {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.path.endsWith('/callback')) return undefined;
    return {
      state: await this.authService.createGoogleState(request.query.invite),
    };
  }

  // Never throws: on failure (or when the user cancels on Google) request.user is null and the
  // controller redirects to /login
  handleRequest<TUser = unknown>(err: unknown, user: TUser): TUser {
    if (err) {
      this.logger.warn(
        `Google sign-in failed: ${err instanceof Error ? err.message : JSON.stringify(err)}`,
      );
    }
    return (user || null) as TUser;
  }
}
