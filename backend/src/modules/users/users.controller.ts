import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { UsersService, type UserSettings } from './users.service';

// The current user's preferences (/settings)
@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('settings')
  settings(@CurrentUser() user: AuthUser): Promise<UserSettings> {
    return this.usersService.settings(user.id);
  }

  @Patch('settings')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateSettingsDto,
  ): Promise<UserSettings> {
    return this.usersService.updateSettings(user.id, dto);
  }
}
