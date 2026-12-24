import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthResponse, AuthUser, GoogleSignInUser } from './auth.service';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleAuthGuard } from './google-auth.guard';
import { isGoogleEnabled } from './google.strategy';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private get frontendUrl(): string {
    return this.config.get<string>('FRONTEND_URL', 'http://localhost:3000');
  }

  @Post('register')
  register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this.authService.login(dto);
  }

  // Public: the login and register pages show "Continue with Google" only when it can work
  @Get('providers')
  providers(): { google: boolean } {
    return { google: isGoogleEnabled(this.config) };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  // With Google keys the guard redirects to Google and this handler never runs.
  // ?invite=<token>: kept through the redirect in the OAuth state (see GoogleAuthGuard)
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  google(@Res() res: Response) {
    res.redirect(`${this.frontendUrl}/login?error=google_disabled`);
  }

  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const user = req.user as GoogleSignInUser | null | undefined;

    if (!user) {
      // access_denied: the user clicked "Cancel" on Google's consent screen
      const error = !isGoogleEnabled(this.config)
        ? 'google_disabled'
        : req.query.error === 'access_denied'
          ? 'google_cancelled'
          : 'google_failed';
      return res.redirect(`${this.frontendUrl}/login?error=${error}`);
    }

    const token = await this.authService.signToken(user);
    // New account that joined the invited workspace: straight into it (its invite is used by now)
    if (user.joinedWorkspaceId) {
      return res.redirect(
        `${this.frontendUrl}/auth/callback?token=${encodeURIComponent(token)}&joined=${encodeURIComponent(user.joinedWorkspaceId)}`,
      );
    }
    // Back to the invite page when the sign-in started there, else /dashboard (frontend default)
    const { invite } = await this.authService.readGoogleState(req.query.state);
    const next = invite
      ? `&next=${encodeURIComponent(`/invite/${invite}`)}`
      : '';
    return res.redirect(
      `${this.frontendUrl}/auth/callback?token=${encodeURIComponent(token)}${next}`,
    );
  }
}
