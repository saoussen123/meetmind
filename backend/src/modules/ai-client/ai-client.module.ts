import { Module } from '@nestjs/common';
import { AiClientService } from './ai-client.service';

@Module({
  providers: [AiClientService]
})
export class AiClientModule {}
