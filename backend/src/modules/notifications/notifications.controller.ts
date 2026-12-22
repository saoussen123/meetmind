import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import type { WorkspaceContext } from '../workspaces/roles';
import {
  CurrentWorkspace,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import {
  NotificationsService,
  type NotificationFeed,
} from './notifications.service';

// The bell of the top bar: the current user's events in the active workspace (any role)
@Controller('notifications')
@UseGuards(JwtAuthGuard, WorkspaceGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  feed(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<NotificationFeed> {
    return this.notifications.feed(user.id, workspace.workspaceId);
  }

  @Post('read-all')
  @HttpCode(204)
  async readAll(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<void> {
    await this.notifications.markAllRead(user.id, workspace.workspaceId);
  }
}
