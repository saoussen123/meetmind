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
import type { User } from '../users/user.entity';
import type { AuthResponse, AuthUser } from './auth.service';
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

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  // With Google keys the guard redirects to Google and this handler never runs
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  google(@Res() res: Response) {
    res.redirect(`${this.frontendUrl}/login?error=google_disabled`);
  }

  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const user = req.user as User | null | undefined;

    if (!user) {
      const error = isGoogleEnabled(this.config)
        ? 'google_failed'
        : 'google_disabled';
      return res.redirect(`${this.frontendUrl}/login?error=${error}`);
    }

    const token = await this.authService.signToken(user);
    return res.redirect(
      `${this.frontendUrl}/auth/callback?token=${encodeURIComponent(token)}`,
    );
  }
}
