import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspaceMember } from '../workspaces/workspace-member.entity';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { Notification } from './notification.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

// The bell of the top bar. Extraction creates the "ready to review" and "task assigned" events;
// WorkspacesService writes "added to the workspace" in the invite's transaction (no import: no cycle).
@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, WorkspaceMember]),
    WorkspacesModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
