import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import { TaskNotificationsService } from '../mail/task-notifications.service';
import type { WorkspaceContext } from '../workspaces/roles';
import {
  CurrentWorkspace,
  Roles,
  RolesGuard,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import { ListTasksQueryDto } from './dto/list-tasks.query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import {
  TasksService,
  type TaskView,
  type TasksSummary,
} from './tasks.service';

// The approved tasks of the active workspace's meetings (/tasks page and dashboard)
@Controller('tasks')
@UseGuards(JwtAuthGuard, WorkspaceGuard, RolesGuard)
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly notifications: TaskNotificationsService,
  ) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query() query: ListTasksQueryDto,
  ): Promise<TaskView[]> {
    return this.tasksService.findAll(
      workspace.workspaceId,
      query,
      new Date(),
      user.id,
    );
  }

  @Get('summary')
  summary(
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<TasksSummary> {
    return this.tasksService.summary(workspace.workspaceId);
  }

  // A member only changes the status of their own tasks (checked by the service); a viewer nothing
  @Patch(':id')
  @Roles('manager', 'member')
  update(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskView> {
    return this.tasksService.update(workspace.workspaceId, id, dto, {
      userId: user.id,
      role: workspace.role,
    });
  }

  // (Re)sends the email to the task's assignee, e.g. after a failure or once their email was added
  @Post(':id/notify')
  @Roles('manager')
  @HttpCode(200)
  notify(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskView> {
    return this.notifications.resend(workspace.workspaceId, user.id, id);
  }
}
