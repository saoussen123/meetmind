import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import type { WorkspaceContext } from '../workspaces/roles';
import {
  CurrentWorkspace,
  Roles,
  RolesGuard,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import type { MeetingWithTaskCount } from '../tasks/task-counts';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { Meeting } from './meeting.entity';
import { MeetingsService } from './meetings.service';
import { TranscriptSegment } from './transcript-segment.entity';
import { TranscriptsService } from './transcripts.service';

// The active workspace's meetings (X-Workspace-Id): every role reads, only the project manager writes
@Controller('meetings')
@UseGuards(JwtAuthGuard, WorkspaceGuard, RolesGuard)
export class MeetingsController {
  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly transcriptsService: TranscriptsService,
  ) {}

  @Get()
  findAll(
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<MeetingWithTaskCount[]> {
    return this.meetingsService.findAll(workspace.workspaceId);
  }

  @Post()
  @Roles('manager')
  create(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateMeetingDto,
  ): Promise<Meeting> {
    return this.meetingsService.create(workspace.workspaceId, user.id, dto);
  }

  @Get(':id')
  findOne(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Meeting> {
    return this.meetingsService.findOne(workspace.workspaceId, id);
  }

  // Final segments saved during the live recording, in speaking order
  @Get(':id/transcript')
  async transcript(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TranscriptSegment[]> {
    // 404 when the meeting is not in the workspace
    await this.meetingsService.findOne(workspace.workspaceId, id);
    return this.transcriptsService.findForMeeting(id);
  }

  @Patch(':id')
  @Roles('manager')
  update(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMeetingDto,
  ): Promise<Meeting> {
    return this.meetingsService.update(workspace.workspaceId, id, dto);
  }

  @Delete(':id')
  @Roles('manager')
  @HttpCode(204)
  remove(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.meetingsService.remove(workspace.workspaceId, id);
  }
}
