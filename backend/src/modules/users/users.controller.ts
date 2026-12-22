import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import {
  Roles,
  RolesGuard,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import {
  UsersService,
  type UserProfile,
  type UserSettings,
} from './users.service';

// The current user's profile (Settings → Account) and preferences (Settings → Integrations)
@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  profile(@CurrentUser() user: AuthUser): Promise<UserProfile> {
    return this.usersService.profile(user.id);
  }

  // Any user, their own account only: the name and the job title (no permission attached)
  @Patch()
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Get('settings')
  settings(@CurrentUser() user: AuthUser): Promise<UserSettings> {
    return this.usersService.settings(user.id);
  }

  // The email setting applies to the tasks this user approves: project manager of the active workspace only
  @Patch('settings')
  @UseGuards(WorkspaceGuard, RolesGuard)
  @Roles('manager')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateSettingsDto,
  ): Promise<UserSettings> {
    return this.usersService.updateSettings(user.id, dto);
  }
}
