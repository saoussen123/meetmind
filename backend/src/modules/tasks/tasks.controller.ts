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
import { ListTasksQueryDto } from './dto/list-tasks.query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import {
  TasksService,
  type TaskView,
  type TasksSummary,
} from './tasks.service';

// The approved tasks of the current user's meetings (/tasks page and dashboard)
@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly notifications: TaskNotificationsService,
  ) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ListTasksQueryDto,
  ): Promise<TaskView[]> {
    return this.tasksService.findAll(user.id, query);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser): Promise<TasksSummary> {
    return this.tasksService.summary(user.id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskView> {
    return this.tasksService.update(user.id, id, dto);
  }

  // (Re)sends the email to the task's assignee, e.g. after a failure or once their email was added
  @Post(':id/notify')
  @HttpCode(200)
  notify(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskView> {
    return this.notifications.resend(user.id, id);
  }
}
