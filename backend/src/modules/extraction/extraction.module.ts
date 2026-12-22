import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiClientModule } from '../ai-client/ai-client.module';
import { Meeting } from '../meetings/meeting.entity';
import { MailModule } from '../mail/mail.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { Task } from '../tasks/task.entity';
import { TrelloModule } from '../trello/trello.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { Decision } from './decision.entity';
import { ExtractionController } from './extraction.controller';
import { ExtractionService } from './extraction.service';

// Decisions and tasks extracted by the AI, and the human review
@Module({
  imports: [
    TypeOrmModule.forFeature([Meeting, Decision, Task]),
    MeetingsModule,
    AiClientModule,
    TrelloModule,
    MailModule,
    WorkspacesModule,
    NotificationsModule,
  ],
  controllers: [ExtractionController],
  providers: [ExtractionService],
  // Used by the recording gateway (extraction after the stop)
  exports: [ExtractionService],
})
export class ExtractionModule {}
