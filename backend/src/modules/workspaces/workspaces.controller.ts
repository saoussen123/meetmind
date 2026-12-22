import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import {
  CreateInviteDto,
  UpdateMemberRoleDto,
  WorkspaceNameDto,
} from './dto/workspace.dto';
import type { WorkspaceContext } from './roles';
import {
  CurrentWorkspace,
  Roles,
  RolesGuard,
  WorkspaceGuard,
} from './workspace.guard';
import {
  WorkspacesService,
  type AcceptedInvite,
  type CreatedInvite,
  type InviteInfo,
  type MemberView,
  type MyWorkspace,
} from './workspaces.service';

// The user's workspaces; /workspaces/:workspaceId/… is guarded by membership (WorkspaceGuard reads the param)
@Controller('workspaces')
@UseGuards(JwtAuthGuard)
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser): Promise<MyWorkspace[]> {
    return this.workspaces.listForUser(user.id);
  }

  // The creator becomes its project manager
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: WorkspaceNameDto,
  ): Promise<MyWorkspace> {
    return this.workspaces.create(user.id, dto.name);
  }

  @Patch(':workspaceId')
  @UseGuards(WorkspaceGuard, RolesGuard)
  @Roles('manager')
  rename(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: WorkspaceNameDto,
  ): Promise<MyWorkspace> {
    return this.workspaces.rename(workspace.workspaceId, dto.name);
  }

  // Any role: name, email, role, job title
  @Get(':workspaceId/members')
  @UseGuards(WorkspaceGuard)
  members(
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<MemberView[]> {
    return this.workspaces.members(workspace.workspaceId);
  }

  @Patch(':workspaceId/members/:userId')
  @UseGuards(WorkspaceGuard, RolesGuard)
  @Roles('manager')
  updateRole(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateMemberRoleDto,
  ): Promise<MemberView> {
    return this.workspaces.updateRole(workspace.workspaceId, userId, dto.role);
  }

  // A project manager removes a member; anyone can remove themself (leave)
  @Delete(':workspaceId/members/:userId')
  @UseGuards(WorkspaceGuard)
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    return this.workspaces.removeMember(workspace, user.id, userId);
  }

  // → { url: FRONTEND_URL/invite/<token>, expiresAt }; emailed when an email is given and SMTP is set up
  @Post(':workspaceId/invites')
  @UseGuards(WorkspaceGuard, RolesGuard)
  @Roles('manager')
  async invite(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateInviteDto,
  ): Promise<CreatedInvite> {
    return this.workspaces.createInvite(workspace.workspaceId, user, dto);
  }
}

// base64url of 32 bytes is 43 characters: anything else is not one of our tokens
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

function checkToken(token: string): string {
  if (!TOKEN.test(token)) {
    throw new NotFoundException('This invite link does not exist.');
  }
  return token;
}

@Controller('invites')
export class InvitesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  // Public: the invite page shows it before the visitor signs in
  @Get(':token')
  info(@Param('token') token: string): Promise<InviteInfo> {
    return this.workspaces.inviteInfo(checkToken(token));
  }

  @Post(':token/accept')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  accept(
    @CurrentUser() user: AuthUser,
    @Param('token') token: string,
  ): Promise<AcceptedInvite> {
    return this.workspaces.acceptInvite(checkToken(token), user);
  }
}
