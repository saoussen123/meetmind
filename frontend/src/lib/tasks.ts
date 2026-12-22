import { daysFromToday } from "@/lib/dates";
import type { ApiTask, ApprovedTaskStatus } from "@/types";

export const TASK_STATUS_FILTERS: { value: ApprovedTaskStatus | "all"; label: string }[] = [
    { value: "all", label: "All" },
    { value: "todo", label: "To do" },
    { value: "in_progress", label: "In progress" },
    { value: "done", label: "Done" },
];

// The 3 views of /tasks, kept in the URL as ?view=member / ?view=meeting
export type TasksView = "task" | "member" | "meeting";

export const TASKS_VIEWS: { value: TasksView; label: string }[] = [
    { value: "task", label: "By task" },
    { value: "member", label: "By member" },
    { value: "meeting", label: "By meeting" },
];

export function parseTasksView(value: string | null): TasksView {
    return TASKS_VIEWS.find((v) => v.value === value)?.value ?? "task";
}

// Same rule as the backend: due before today and not done yet
export function isOverdue(task: Pick<ApiTask, "dueDate" | "status">, now = new Date()): boolean {
    return task.dueDate !== null && task.status !== "done" && daysFromToday(task.dueDate, now) < 0;
}

// The name, else the email; null = unassigned
export function assigneeOf(task: Pick<ApiTask, "assigneeName" | "assigneeEmail">): string | null {
    return task.assigneeName || task.assigneeEmail || null;
}

export type TaskGroup = { key: string; tasks: ApiTask[] };

// One group per assignee (case ignored), by name; "Unassigned" (assignee null) last.
// The tasks keep the order of GET /tasks.
export function groupByMember(tasks: ApiTask[]): (TaskGroup & { assignee: string | null })[] {
    const groups = new Map<string, TaskGroup & { assignee: string | null }>();
    for (const task of tasks) {
        const assignee = assigneeOf(task);
        const key = assignee?.toLowerCase() ?? "";
        const group = groups.get(key) ?? { key, assignee, tasks: [] };
        group.tasks.push(task);
        groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => {
        if (a.assignee === null) return 1;
        if (b.assignee === null) return -1;
        return a.assignee.localeCompare(b.assignee);
    });
}

// One group per meeting, newest meeting first
export function groupByMeeting(tasks: ApiTask[]): (TaskGroup & { meeting: ApiTask["meeting"] })[] {
    const groups = new Map<string, TaskGroup & { meeting: ApiTask["meeting"] }>();
    for (const task of tasks) {
        const group = groups.get(task.meeting.id) ?? { key: task.meeting.id, meeting: task.meeting, tasks: [] };
        group.tasks.push(task);
        groups.set(task.meeting.id, group);
    }
    return [...groups.values()].sort((a, b) => b.meeting.date.localeCompare(a.meeting.date));
}
