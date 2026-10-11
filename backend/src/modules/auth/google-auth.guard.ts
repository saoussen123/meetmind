import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { isGoogleEnabled } from './google.strategy';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  private readonly logger = new Logger(GoogleAuthGuard.name);

  constructor(private readonly config: ConfigService) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Without Google keys the strategy is not registered: the controller redirects instead
    if (!isGoogleEnabled(this.config)) {
      return true;
    }
    return super.canActivate(context);
  }

  // Never throws: on failure request.user is null and the controller redirects to /login
  handleRequest<TUser = unknown>(err: unknown, user: TUser): TUser {
    if (err) {
      this.logger.warn(
        `Google sign-in failed: ${err instanceof Error ? err.message : JSON.stringify(err)}`,
      );
    }
    return (user || null) as TUser;
  }
}
