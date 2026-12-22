import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import type { TaskView } from '../tasks/tasks.service';
import type { WorkspaceContext } from '../workspaces/roles';
import {
  CurrentWorkspace,
  Roles,
  RolesGuard,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import { ConnectTrelloDto } from './dto/connect-trello.dto';
import { CreateTrelloBoardDto } from './dto/create-trello-board.dto';
import { TrelloTargetDto } from './dto/trello-target.dto';
import {
  TrelloService,
  type BoardTarget,
  type TrelloBoard,
  type TrelloList,
  type TrelloRecent,
  type TrelloStatus,
} from './trello.service';

// The Trello integration (Settings → Integrations) is the project manager's: every route but the
// dashboard's recent activity is manager-only in the active workspace (X-Workspace-Id)
@Controller('trello')
@UseGuards(JwtAuthGuard, WorkspaceGuard, RolesGuard)
@Roles('manager')
export class TrelloController {
  constructor(private readonly trelloService: TrelloService) {}

  @Get('auth-url')
  authUrl(): { url: string } {
    return this.trelloService.authUrl();
  }

  @Post('connect')
  @HttpCode(200)
  connect(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: ConnectTrelloDto,
  ): Promise<TrelloStatus> {
    return this.trelloService.connect(
      workspace.workspaceId,
      user.id,
      dto.token,
    );
  }

  @Delete('connect')
  @HttpCode(204)
  disconnect(@CurrentUser() user: AuthUser): Promise<void> {
    return this.trelloService.disconnect(user.id);
  }

  @Get('status')
  status(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<TrelloStatus> {
    return this.trelloService.status(workspace.workspaceId, user.id);
  }

  // A new board with 5 lists (Backlog → Done), saved as the workspace's target ("To Do")
  @Post('boards')
  @HttpCode(201)
  createBoard(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateTrelloBoardDto,
  ): Promise<BoardTarget> {
    return this.trelloService.createBoard(
      workspace.workspaceId,
      user.id,
      dto.name,
    );
  }

  @Get('boards')
  boards(@CurrentUser() user: AuthUser): Promise<TrelloBoard[]> {
    return this.trelloService.boards(user.id);
  }

  @Get('boards/:id/lists')
  lists(
    @CurrentUser() user: AuthUser,
    @Param('id') boardId: string,
  ): Promise<TrelloList[]> {
    return this.trelloService.lists(user.id, boardId);
  }

  @Patch('target')
  setTarget(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: TrelloTargetDto,
  ): Promise<TrelloStatus> {
    return this.trelloService.setTarget(workspace.workspaceId, user.id, dto);
  }

  // Manual send, or retry after an error
  @Post('tasks/:id/send')
  @HttpCode(200)
  sendTask(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskView> {
    return this.trelloService.sendTask(workspace.workspaceId, user.id, id);
  }

  // Any role: the dashboard's "Sent to Trello" card
  @Get('recent')
  @Roles('manager', 'member', 'viewer')
  recent(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query('limit', new DefaultValuePipe(5), ParseIntPipe) limit: number,
  ): Promise<TrelloRecent> {
    return this.trelloService.recent(
      workspace.workspaceId,
      user.id,
      Math.min(Math.max(limit, 1), 20),
    );
  }
}
