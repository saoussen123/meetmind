import type { WorkspaceRole } from "@/types";

// The only place role names are written for the UI. The stored values stay 'manager' | 'member' | 'viewer'
// (same labels as backend/src/modules/workspaces/roles.ts, used in the emails and the API errors).
export const ROLE_LABELS: Record<WorkspaceRole, string> = {
    manager: "Project manager",
    member: "Member",
    viewer: "Viewer",
};

export const ROLE_OPTIONS: { value: WorkspaceRole; label: string; description: string }[] = [
    { value: "manager", label: ROLE_LABELS.manager, description: "Everything: meetings, reviews, members and integrations." },
    { value: "member", label: ROLE_LABELS.member, description: "Reads everything, updates the status of their own tasks." },
    { value: "viewer", label: ROLE_LABELS.viewer, description: "Read-only." },
];

// Where an action is hidden for a member or a viewer
export const MANAGER_ONLY = "Only the project manager can do this.";
export const MANAGER_ONLY_SETTINGS = "Only the project manager can invite people, change roles and manage integrations.";
