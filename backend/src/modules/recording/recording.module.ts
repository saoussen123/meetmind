import { Module } from '@nestjs/common';
import { AiClientModule } from '../ai-client/ai-client.module';
import { AuthModule } from '../auth/auth.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { RecordingGateway } from './recording.gateway';
import { RecordingService } from './recording.service';

// Live recording: browser audio → ai-service (Speechmatics) → transcript saved and sent back
@Module({
  imports: [AuthModule, MeetingsModule, AiClientModule],
  providers: [RecordingGateway, RecordingService],
})
export class RecordingModule {}
