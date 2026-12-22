import { formatShortDate } from "@/lib/dates";
import type { MeetingTask } from "@/types";

// "Adam · due Dec 11" (nothing that was not said: no assignee / no date are shown as such)
export default function TaskDetails({ task }: { task: Pick<MeetingTask, "assigneeName" | "assigneeEmail" | "dueDate"> }) {
    const assignee = task.assigneeName || task.assigneeEmail;
    return (
        <p className="text-sm text-muted">
            {assignee ? <span className="font-semibold text-ink">{assignee}</span> : "No assignee"}
            {" · "}
            {task.dueDate ? `due ${formatShortDate(task.dueDate)}` : "no due date"}
        </p>
    );
}
