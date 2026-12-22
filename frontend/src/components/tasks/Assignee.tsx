import { initialsOf } from "@/lib/people";
import { assigneeOf } from "@/lib/tasks";
import type { ApiTask } from "@/types";

export function AssigneeAvatar({ name }: { name: string }) {
    return (
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
            {initialsOf(name)}
        </span>
    );
}

// Initials + name, or "Unassigned"
export default function Assignee({ task }: { task: Pick<ApiTask, "assigneeName" | "assigneeEmail"> }) {
    const name = assigneeOf(task);
    if (!name) return <span className="text-sm text-muted">Unassigned</span>;
    return (
        <span className="flex min-w-0 items-center gap-2">
            <AssigneeAvatar name={name} />
            <span className="truncate text-sm font-semibold text-ink">{name}</span>
        </span>
    );
}
