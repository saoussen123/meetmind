import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '../tasks/task.entity';
import { User } from '../users/user.entity';
import { MailService } from './mail.service';
import { TaskNotificationsService } from './task-notifications.service';

// SMTP emails: the assignees of approved tasks are notified
@Module({
  imports: [TypeOrmModule.forFeature([Task, User])],
  providers: [MailService, TaskNotificationsService],
  // Used by the review (after the approval) and POST /tasks/:id/notify
  // MailService: the workspace invites
  exports: [TaskNotificationsService, MailService],
})
export class MailModule {}
