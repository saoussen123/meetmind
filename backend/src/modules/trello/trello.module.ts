import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { Task } from '../tasks/task.entity';
import { TrelloConnection } from './trello-connection.entity';
import { TrelloController } from './trello.controller';
import { TrelloService } from './trello.service';

// Each user's Trello account, and approved tasks sent as cards
@Module({
  imports: [TypeOrmModule.forFeature([TrelloConnection, Task, Meeting])],
  controllers: [TrelloController],
  providers: [TrelloService],
  // Used by the extraction review (approved tasks are sent after the save)
  exports: [TrelloService],
})
export class TrelloModule {}
