import { ROLE_LABELS } from "@/lib/roles";
import type { WorkspaceRole } from "@/types";

// A role is a permission (not a job title): project manager in the accent color, member and viewer in neutral grey
const styles: Record<WorkspaceRole, string> = {
    manager: "border-accent-soft bg-accent-soft text-accent",
    member: "border-line bg-subtle text-muted",
    viewer: "border-line bg-subtle text-muted",
};


type RoleBadgeProps = {
    role: WorkspaceRole;
    short?: boolean;
    className?: string;
};

export default function RoleBadge({ role, short = false, className = "" }: RoleBadgeProps) {
    return (
        <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-tight font-bold whitespace-nowrap ${styles[role]} ${className}`}
        >
            {/* A viewer can only read: the lock says so */}
            {role === "viewer" && (
                <svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
            )}
            {/* In tight lists (the workspace menu): "PM" instead of "Project manager" */}
            {short && role === "manager" ? (
                <abbr title={ROLE_LABELS.manager} className="no-underline">
                    PM
                </abbr>
            ) : (
                ROLE_LABELS[role]
            )}
        </span>
    );
}
