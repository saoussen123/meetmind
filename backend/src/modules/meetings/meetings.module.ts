import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { Meeting } from './meeting.entity';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { TranscriptSegment } from './transcript-segment.entity';
import { TranscriptsService } from './transcripts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Meeting, TranscriptSegment]),
    WorkspacesModule,
  ],
  controllers: [MeetingsController],
  providers: [MeetingsService, TranscriptsService],
  // Used by the recording gateway
  exports: [MeetingsService, TranscriptsService],
})
export class MeetingsModule {}
