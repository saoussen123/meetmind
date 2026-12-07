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
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { Meeting } from './meeting.entity';
import { MeetingsService } from './meetings.service';
import { TranscriptSegment } from './transcript-segment.entity';
import { TranscriptsService } from './transcripts.service';

@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class MeetingsController {
  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly transcriptsService: TranscriptsService,
  ) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser): Promise<Meeting[]> {
    return this.meetingsService.findAll(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMeetingDto,
  ): Promise<Meeting> {
    return this.meetingsService.create(user.id, dto);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Meeting> {
    return this.meetingsService.findOne(user.id, id);
  }

  // Final segments saved during the live recording, in speaking order
  @Get(':id/transcript')
  async transcript(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TranscriptSegment[]> {
    // 404 when the meeting is not the user's
    await this.meetingsService.findOne(user.id, id);
    return this.transcriptsService.findForMeeting(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMeetingDto,
  ): Promise<Meeting> {
    return this.meetingsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.meetingsService.remove(user.id, id);
  }
}
