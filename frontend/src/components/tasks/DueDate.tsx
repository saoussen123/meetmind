import { formatShortDate } from "@/lib/dates";
import { isOverdue } from "@/lib/tasks";
import type { ApiTask } from "@/types";

// "Dec 11", in red with "overdue" when the date has passed; "—" without a date
export default function DueDate({ task }: { task: Pick<ApiTask, "dueDate" | "status"> }) {
    if (!task.dueDate) {
        return (
            <span className="text-muted">
                <span aria-hidden="true">—</span>
                <span className="sr-only">No due date</span>
            </span>
        );
    }
    if (isOverdue(task)) {
        return (
            <span className="font-mono text-[13px] font-semibold whitespace-nowrap text-status-error-text">
                {formatShortDate(task.dueDate)}
                <span className="sr-only"> (overdue)</span>
            </span>
        );
    }
    return <span className="font-mono text-[13px] whitespace-nowrap text-ink">{formatShortDate(task.dueDate)}</span>;
}
