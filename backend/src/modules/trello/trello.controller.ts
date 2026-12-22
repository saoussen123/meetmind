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

// The current user's Trello connection (/settings) and the tasks sent to Trello
@Controller('trello')
@UseGuards(JwtAuthGuard)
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
    @Body() dto: ConnectTrelloDto,
  ): Promise<TrelloStatus> {
    return this.trelloService.connect(user.id, dto.token);
  }

  @Delete('connect')
  @HttpCode(204)
  disconnect(@CurrentUser() user: AuthUser): Promise<void> {
    return this.trelloService.disconnect(user.id);
  }

  @Get('status')
  status(@CurrentUser() user: AuthUser): Promise<TrelloStatus> {
    return this.trelloService.status(user.id);
  }

  // A new board with 5 lists (Backlog → Done), saved as the default target ("To Do")
  @Post('boards')
  @HttpCode(201)
  createBoard(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTrelloBoardDto,
  ): Promise<BoardTarget> {
    return this.trelloService.createBoard(user.id, dto.name);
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
    @Body() dto: TrelloTargetDto,
  ): Promise<TrelloStatus> {
    return this.trelloService.setTarget(user.id, dto);
  }

  // Manual send, or retry after an error
  @Post('tasks/:id/send')
  @HttpCode(200)
  sendTask(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskView> {
    return this.trelloService.sendTask(user.id, id);
  }

  @Get('recent')
  recent(
    @CurrentUser() user: AuthUser,
    @Query('limit', new DefaultValuePipe(5), ParseIntPipe) limit: number,
  ): Promise<TrelloRecent> {
    return this.trelloService.recent(user.id, Math.min(Math.max(limit, 1), 20));
  }
}
