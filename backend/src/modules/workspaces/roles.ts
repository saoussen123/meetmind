// Roles are permissions (job titles are separate and give none):
// manager ("Project manager"): everything · member ("Member"): reads, and the status of their own tasks ·
// viewer ("Viewer"): read-only
export const WORKSPACE_ROLES = ['manager', 'member', 'viewer'] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

// What people see (emails, errors); the stored values stay 'manager' | 'member' | 'viewer'.
// Same labels as frontend/src/lib/roles.ts.
export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  manager: 'Project manager',
  member: 'Member',
  viewer: 'Viewer',
};

// The active workspace of a request, attached by WorkspaceGuard
export type WorkspaceContext = { workspaceId: string; role: WorkspaceRole };

export const WORKSPACE_NAME_MAX_LENGTH = 60;
export const JOB_TITLE_MAX_LENGTH = 50;

// An invite link is valid this long
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const MANAGER_ONLY = 'Only the project manager can do this.';
export const LAST_MANAGER =
  'A workspace needs at least one project manager: make someone else project manager first.';

// "Feriel's workspace" (the email's local part when there is no first name), at most 60 characters
export function personalWorkspaceName(user: {
  firstName: string | null;
  email: string;
}): string {
  const owner = user.firstName?.trim() || user.email.split('@')[0];
  const suffix = "'s workspace";
  return (
    owner.slice(0, WORKSPACE_NAME_MAX_LENGTH - suffix.length) + suffix
  ).trim();
}
