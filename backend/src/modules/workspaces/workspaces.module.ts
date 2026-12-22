import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from '../mail/mail.module';
import { User } from '../users/user.entity';
import { RolesGuard, WorkspaceGuard } from './workspace.guard';
import { WorkspaceInvite } from './workspace-invite.entity';
import { WorkspaceMember } from './workspace-member.entity';
import { Workspace } from './workspace.entity';
import {
  InvitesController,
  WorkspacesController,
} from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

// Teams, their members' roles and invite links. Modules with workspace-scoped routes import it
// for WorkspaceGuard / RolesGuard (they need WorkspacesService).
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Workspace,
      WorkspaceMember,
      WorkspaceInvite,
      User,
    ]),
    MailModule,
  ],
  controllers: [WorkspacesController, InvitesController],
  providers: [WorkspacesService, WorkspaceGuard, RolesGuard],
  exports: [WorkspacesService, WorkspaceGuard, RolesGuard],
})
export class WorkspacesModule {}
