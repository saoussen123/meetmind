import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { AuthUser } from '../auth/auth.service';
import {
  MANAGER_ONLY,
  type WorkspaceContext,
  type WorkspaceRole,
} from './roles';
import { WorkspacesService } from './workspaces.service';

export const WORKSPACE_HEADER = 'x-workspace-id';
const ROLES_KEY = 'workspaceRoles';

type WorkspaceRequest = {
  user?: AuthUser;
  params?: Record<string, string | undefined>;
  headers: Record<string, string | string[] | undefined>;
  workspace?: WorkspaceContext;
};

// The roles allowed on a route (checked by RolesGuard, after WorkspaceGuard). Without it, any member.
export const Roles = (...roles: WorkspaceRole[]) =>
  SetMetadata(ROLES_KEY, roles);

// The active workspace and the user's role in it (set by WorkspaceGuard)
export const CurrentWorkspace = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceContext => {
    const workspace = ctx
      .switchToHttp()
      .getRequest<WorkspaceRequest>().workspace;
    if (!workspace) {
      throw new Error('@CurrentWorkspace() needs WorkspaceGuard on the route');
    }
    return workspace;
  },
);

// After JwtAuthGuard. The workspace is the :workspaceId route parameter (/workspaces/:workspaceId/…),
// else the X-Workspace-Id header sent by the frontend on every call.
// Missing, malformed or not one of the user's workspaces → 403 (its existence is not revealed).
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly workspaces: WorkspacesService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WorkspaceRequest>();
    const header = request.headers[WORKSPACE_HEADER];
    const workspaceId =
      request.params?.workspaceId ??
      (Array.isArray(header) ? header[0] : header);
    const userId = request.user?.id;

    if (!userId || !workspaceId || !isUUID(workspaceId)) {
      throw new ForbiddenException('Choose a workspace first.');
    }
    const role = await this.workspaces.roleOf(workspaceId, userId);
    if (!role) {
      throw new ForbiddenException('You are not a member of this workspace.');
    }
    request.workspace = { workspaceId, role };
    return true;
  }
}

// After WorkspaceGuard: 403 when the user's role is not in @Roles(...)
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<WorkspaceRole[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!roles || roles.length === 0) return true;
    const role = context.switchToHttp().getRequest<WorkspaceRequest>()
      .workspace?.role;
    if (!role || !roles.includes(role)) {
      throw new ForbiddenException(
        roles.length === 1 && roles[0] === 'manager'
          ? MANAGER_ONLY
          : 'Your role in this workspace does not allow this.',
      );
    }
    return true;
  }
}
