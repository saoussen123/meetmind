import type { TaskStatus } from "@/types";

const styles: Record<TaskStatus, { label: string; badge: string }> = {
    proposed: { label: "Proposed", badge: "bg-status-review-bg text-status-review-text" },
    todo: { label: "To do", badge: "bg-surface text-ink ring-1 ring-line-strong ring-inset" },
    in_progress: { label: "In progress", badge: "bg-accent-soft text-accent" },
    done: { label: "Done", badge: "bg-status-done-bg text-status-done-text" },
    rejected: { label: "Rejected", badge: "bg-status-imported-bg text-status-imported-text" },
};

export default function TaskStatusBadge({ status }: { status: TaskStatus }) {
    const s = styles[status];
    return <span className={`inline-flex shrink-0 items-center rounded-badge px-2 py-0.5 text-xs font-semibold ${s.badge}`}>{s.label}</span>;
}
