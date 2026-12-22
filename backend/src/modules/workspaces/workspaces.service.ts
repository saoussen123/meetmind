import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { inviteEmail } from '../mail/invite-email';
import { MailService, maskEmail } from '../mail/mail.service';
import { Notification } from '../notifications/notification.entity';
import { workspaceJoinedNotification } from '../notifications/notifications.service';
import { User } from '../users/user.entity';
import {
  INVITE_TTL_MS,
  LAST_MANAGER,
  MANAGER_ONLY,
  personalWorkspaceName,
  type WorkspaceContext,
  type WorkspaceRole,
} from './roles';
import { WorkspaceInvite } from './workspace-invite.entity';
import { WorkspaceMember } from './workspace-member.entity';
import { Workspace } from './workspace.entity';

// GET /workspaces: one of my workspaces and my role in it
export type MyWorkspace = {
  id: string;
  name: string;
  role: WorkspaceRole;
  createdAt: Date;
};

// GET /workspaces/:workspaceId/members
export type MemberView = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  name: string; // "First Last", else the email
  email: string;
  jobTitle: string | null;
  role: WorkspaceRole;
  joinedAt: Date;
};

// POST /workspaces/:workspaceId/invites
export type CreatedInvite = {
  url: string;
  expiresAt: Date;
  role: WorkspaceRole;
  email: string | null;
  // sent / failed: the invite was emailed or not · not_configured: no SMTP server · none: no email given
  emailStatus: 'sent' | 'failed' | 'not_configured' | 'none';
};

// GET /invites/:token (public: no email, no ids)
export type InviteInfo = {
  workspaceName: string;
  inviterName: string;
  role: WorkspaceRole;
  status: 'valid' | 'expired' | 'used';
  expiresAt: Date;
};

export type AcceptedInvite = {
  workspaceId: string;
  workspaceName: string;
  role: WorkspaceRole;
  alreadyMember: boolean;
};

const displayName = (user: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string =>
  [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
  user.email;

@Injectable()
export class WorkspacesService {
  private readonly logger = new Logger(WorkspacesService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly mail: MailService,
    @InjectRepository(Workspace)
    private readonly workspacesRepository: Repository<Workspace>,
    @InjectRepository(WorkspaceMember)
    private readonly membersRepository: Repository<WorkspaceMember>,
    @InjectRepository(WorkspaceInvite)
    private readonly invitesRepository: Repository<WorkspaceInvite>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  private frontendUrl(): string {
    return this.config
      .get<string>('FRONTEND_URL', 'http://localhost:3000')
      .replace(/\/+$/, '');
  }

  // ===== Membership (WorkspaceGuard) =====

  async roleOf(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceRole | null> {
    const member = await this.membersRepository.findOne({
      where: { workspaceId, userId },
      select: { id: true, role: true },
    });
    return member?.role ?? null;
  }

  // ===== Workspaces =====

  async listForUser(userId: string): Promise<MyWorkspace[]> {
    const members = await this.membersRepository.find({
      where: { userId },
      relations: { workspace: true },
      order: { joinedAt: 'ASC' },
    });
    return members
      .filter((m) => m.workspace)
      .map((m) => ({
        id: m.workspaceId,
        name: m.workspace!.name,
        role: m.role,
        createdAt: m.workspace!.createdAt,
      }));
  }

  // The creator becomes its manager
  async create(userId: string, name: string): Promise<MyWorkspace> {
    return this.dataSource.transaction(async (manager) => {
      const workspace = await manager.save(
        manager.create(Workspace, { name: name.trim(), createdById: userId }),
      );
      await manager.insert(WorkspaceMember, {
        workspaceId: workspace.id,
        userId,
        role: 'manager',
      });
      return {
        id: workspace.id,
        name: workspace.name,
        role: 'manager' as const,
        createdAt: workspace.createdAt,
      };
    });
  }

  // A new account starts with "<first name>'s workspace" (like the migration did for existing ones)
  createPersonal(user: Pick<User, 'id' | 'firstName' | 'email'>) {
    return this.create(user.id, personalWorkspaceName(user));
  }

  async rename(workspaceId: string, name: string): Promise<MyWorkspace> {
    await this.workspacesRepository.update(workspaceId, { name: name.trim() });
    const workspace = await this.workspacesRepository.findOneByOrFail({
      id: workspaceId,
    });
    return {
      id: workspace.id,
      name: workspace.name,
      role: 'manager',
      createdAt: workspace.createdAt,
    };
  }

  // ===== Members =====

  async members(workspaceId: string): Promise<MemberView[]> {
    const members = await this.membersRepository.find({
      where: { workspaceId },
      relations: { user: true },
      order: { joinedAt: 'ASC' },
    });
    return members
      .filter((m) => m.user)
      .map(({ user, role, joinedAt }) => ({
        userId: user!.id,
        firstName: user!.firstName,
        lastName: user!.lastName,
        name: displayName(user!),
        email: user!.email,
        jobTitle: user!.jobTitle,
        role,
        joinedAt,
      }));
  }

  // The row of the workspace, locked until the end of the transaction: role changes and removals of the
  // same workspace run one after the other, so two of them can never remove the last two managers together.
  private async lockWorkspace(
    manager: EntityManager,
    workspaceId: string,
  ): Promise<void> {
    await manager
      .getRepository(Workspace)
      .createQueryBuilder('workspace')
      .setLock('pessimistic_write')
      .where('workspace.id = :workspaceId', { workspaceId })
      .getOneOrFail();
  }

  private async memberOrFail(
    manager: EntityManager,
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMember> {
    const member = await manager.findOne(WorkspaceMember, {
      where: { workspaceId, userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return member;
  }

  private async otherManagers(
    manager: EntityManager,
    workspaceId: string,
    userId: string,
  ): Promise<number> {
    return manager
      .getRepository(WorkspaceMember)
      .createQueryBuilder('member')
      .where('member.workspaceId = :workspaceId', { workspaceId })
      .andWhere('member.role = :role', { role: 'manager' })
      .andWhere('member.userId <> :userId', { userId })
      .getCount();
  }

  // PATCH /workspaces/:workspaceId/members/:userId (manager): never demotes the last manager
  async updateRole(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Promise<MemberView> {
    await this.dataSource.transaction(async (manager) => {
      await this.lockWorkspace(manager, workspaceId);
      const member = await this.memberOrFail(manager, workspaceId, userId);
      if (member.role === role) return;
      if (
        member.role === 'manager' &&
        (await this.otherManagers(manager, workspaceId, userId)) === 0
      ) {
        throw new ConflictException(LAST_MANAGER);
      }
      await manager.update(WorkspaceMember, member.id, { role });
    });
    const updated = (await this.members(workspaceId)).find(
      (m) => m.userId === userId,
    );
    if (!updated) throw new NotFoundException('Member not found');
    return updated;
  }

  // DELETE /workspaces/:workspaceId/members/:userId: a manager removes someone, anyone removes themself
  // (leaves). The last manager can do neither. Their tasks stay, unassigned from them.
  async removeMember(
    context: WorkspaceContext,
    actorId: string,
    userId: string,
  ): Promise<void> {
    if (userId !== actorId && context.role !== 'manager') {
      throw new ForbiddenException(MANAGER_ONLY);
    }
    await this.dataSource.transaction(async (manager) => {
      await this.lockWorkspace(manager, context.workspaceId);
      const member = await this.memberOrFail(
        manager,
        context.workspaceId,
        userId,
      );
      if (
        member.role === 'manager' &&
        (await this.otherManagers(manager, context.workspaceId, userId)) === 0
      ) {
        throw new ConflictException(LAST_MANAGER);
      }
      await manager.delete(WorkspaceMember, member.id);
      // A former member no longer counts as an assignee who may change the status
      await manager.query(
        `UPDATE "tasks" SET "assigneeUserId" = NULL WHERE "workspaceId" = $1 AND "assigneeUserId" = $2`,
        [context.workspaceId, userId],
      );
    });
  }

  // ===== Invites =====

  async createInvite(
    workspaceId: string,
    inviter: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>,
    input: {
      role?: WorkspaceRole;
      email?: string | null;
    },
    now = new Date(),
  ): Promise<CreatedInvite> {
    const role = input.role ?? 'member';
    const email = input.email?.trim().toLowerCase() || null;
    const invite = await this.invitesRepository.save(
      this.invitesRepository.create({
        workspaceId,
        token: randomBytes(32).toString('base64url'),
        role,
        email,
        createdById: inviter.id,
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      }),
    );
    const url = `${this.frontendUrl()}/invite/${invite.token}`;

    let emailStatus: CreatedInvite['emailStatus'] = 'none';
    if (email) {
      emailStatus = await this.sendInviteEmail(
        workspaceId,
        inviter,
        email,
        role,
        url,
        invite.expiresAt,
      );
    }
    return { url, expiresAt: invite.expiresAt, role, email, emailStatus };
  }

  // Never throws: the link works anyway (the manager can copy it)
  private async sendInviteEmail(
    workspaceId: string,
    inviter: Pick<User, 'firstName' | 'lastName' | 'email'>,
    to: string,
    role: WorkspaceRole,
    url: string,
    expiresAt: Date,
  ): Promise<CreatedInvite['emailStatus']> {
    if (!this.mail.isConfigured()) return 'not_configured';
    try {
      const workspace = await this.workspacesRepository.findOneByOrFail({
        id: workspaceId,
      });
      const message = inviteEmail({
        inviterName: displayName(inviter),
        workspaceName: workspace.name,
        role,
        url,
        expiresAt,
      });
      await this.mail.send({ to, ...message });
      this.logger.log(
        `Invite email sent (workspace ${workspaceId}) to ${maskEmail(to)}`,
      );
      return 'sent';
    } catch (error) {
      this.logger.warn(
        `Invite email FAILED (workspace ${workspaceId}) to ${maskEmail(to)}: ${this.mail.describeError(error)}`,
      );
      return 'failed';
    }
  }

  private inviteStatus(
    invite: WorkspaceInvite,
    now: Date,
  ): InviteInfo['status'] {
    if (invite.usedAt) return 'used';
    if (invite.expiresAt.getTime() <= now.getTime()) return 'expired';
    return 'valid';
  }

  // GET /invites/:token (public)
  async inviteInfo(token: string, now = new Date()): Promise<InviteInfo> {
    const invite = await this.invitesRepository.findOne({
      where: { token },
      relations: { workspace: true, createdBy: true },
    });
    if (!invite || !invite.workspace) {
      throw new NotFoundException('This invite link does not exist.');
    }
    return {
      workspaceName: invite.workspace.name,
      inviterName: invite.createdBy ? displayName(invite.createdBy) : '',
      role: invite.role,
      status: this.inviteStatus(invite, now),
      expiresAt: invite.expiresAt,
    };
  }

  // POST /invites/:token/accept: joins with the invite's role, once. Accepting again (or being a member
  // already) changes nothing. The invite row is locked: two accepts of the same link cannot both join.
  async acceptInvite(
    token: string,
    user: Pick<User, 'id' | 'email'>,
    now = new Date(),
  ): Promise<AcceptedInvite> {
    return this.dataSource.transaction(async (manager) => {
      const invite = await manager
        .getRepository(WorkspaceInvite)
        .createQueryBuilder('invite')
        .setLock('pessimistic_write')
        .where('invite.token = :token', { token })
        .getOne();
      if (!invite) {
        throw new NotFoundException('This invite link does not exist.');
      }
      const workspace = await manager.findOneByOrFail(Workspace, {
        id: invite.workspaceId,
      });
      const existing = await manager.findOne(WorkspaceMember, {
        where: { workspaceId: invite.workspaceId, userId: user.id },
      });
      if (existing) {
        return {
          workspaceId: workspace.id,
          workspaceName: workspace.name,
          role: existing.role,
          alreadyMember: true,
        };
      }

      const status = this.inviteStatus(invite, now);
      if (status === 'used') {
        throw new ConflictException('This invite link was already used.');
      }
      if (status === 'expired') {
        throw new GoneException(
          'This invite link has expired. Ask for a new one.',
        );
      }
      if (invite.email && invite.email !== user.email.toLowerCase()) {
        throw new ForbiddenException(
          'This invite was sent to another email address. Sign in with that account.',
        );
      }

      await manager.insert(WorkspaceMember, {
        workspaceId: invite.workspaceId,
        userId: user.id,
        role: invite.role,
      });
      await manager.update(WorkspaceInvite, invite.id, {
        usedAt: now,
        usedById: user.id,
      });
      // The new member's bell: "You were added to <workspace>"
      await manager.insert(
        Notification,
        workspaceJoinedNotification(user.id, workspace),
      );
      return {
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        role: invite.role,
        alreadyMember: false,
      };
    });
  }

  // ===== Assignees =====

  // The members as { name, email } to match a task's assignee against (approval)
  async directory(
    workspaceId: string,
  ): Promise<{ userId: string; name: string; email: string }[]> {
    return (await this.members(workspaceId)).map((m) => ({
      userId: m.userId,
      name: m.name,
      email: m.email,
    }));
  }

  // For the inviter / actor names
  findUser(userId: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ id: userId });
  }
}
