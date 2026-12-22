import { Module } from '@nestjs/common';
import { AiClientModule } from '../ai-client/ai-client.module';
import { AuthModule } from '../auth/auth.module';
import { ExtractionModule } from '../extraction/extraction.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { RecordingGateway } from './recording.gateway';
import { RecordingService } from './recording.service';

// Live recording: browser audio → ai-service (Speechmatics) → transcript saved and sent back,
// then the AI extraction starts in the background
@Module({
  imports: [
    AuthModule,
    MeetingsModule,
    AiClientModule,
    ExtractionModule,
    WorkspacesModule,
  ],
  providers: [RecordingGateway, RecordingService],
})
export class RecordingModule {}
