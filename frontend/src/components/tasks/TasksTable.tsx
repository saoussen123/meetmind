"use client";

import Assignee from "@/components/tasks/Assignee";
import DueDate from "@/components/tasks/DueDate";
import TaskStatusBadge from "@/components/meetings/TaskStatusBadge";
import ActionsMenu, { type ActionsMenuItem } from "@/components/ui/ActionsMenu";
import type { ApiTask, ApprovedTaskStatus } from "@/types";

export type TaskActions = {
    onOpen: (task: ApiTask) => void; // the details modal
    onEdit: (task: ApiTask) => void;
    onSetStatus: (task: ApiTask, status: ApprovedTaskStatus) => void;
    onRetryTrello: (task: ApiTask) => void; // after a failed send to Trello
    sendingTrelloId?: string | null; // the task being sent right now
    onResendEmail: (task: ApiTask) => void; // after a failed email to the assignee
    notifyingId?: string | null; // the task being emailed right now
    // Project manager: edit, retry Trello, resend the email
    canManage: boolean;
    // Project manager: every task · member: the tasks assigned to them · viewer: none
    canSetStatus: (task: ApiTask) => boolean;
};

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

// A mail icon once the assignee was emailed ("Emailed on Dec 21, 2026"), or the error and "Resend email"
function EmailCell({ task, onResendEmail, notifyingId, canManage }: Pick<TaskActions, "onResendEmail" | "notifyingId" | "canManage"> & { task: ApiTask }) {
    if (task.notifiedAt) {
        const label = `Emailed on ${dayFormat.format(new Date(task.notifiedAt))}`;
        return (
            <span title={label} className="inline-flex items-center text-muted">
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                </svg>
                <span className="sr-only">{label}</span>
            </span>
        );
    }
    if (task.notifyError) {
        const sending = notifyingId === task.id;
        return (
            <span className="flex min-w-0 items-center gap-2 text-[13px]">
                <span title={task.notifyError} className="max-w-[360px] truncate text-danger">
                    Email not sent: {task.notifyError}
                </span>
                {canManage && (
                    <button
                        type="button"
                        onClick={() => onResendEmail(task)}
                        disabled={sending}
                        aria-label={`Resend the email of “${task.title}”`}
                        className="shrink-0 font-semibold text-accent hover:text-accent-hover hover:underline disabled:opacity-60"
                    >
                        {sending ? "Sending…" : "Resend email"}
                    </button>
                )}
            </span>
        );
    }
    return null;
}

// "Trello ↗" once the card exists, or the error and "Retry" when the send failed
function TrelloCell({ task, onRetryTrello, sendingTrelloId, canManage }: Pick<TaskActions, "onRetryTrello" | "sendingTrelloId" | "canManage"> & { task: ApiTask }) {
    if (task.trelloCardUrl) {
        return (
            <a
                href={task.trelloCardUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open “${task.title}” in Trello (new tab)`}
                className="inline-flex items-center gap-1 text-[13px] font-semibold"
            >
                Trello
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 17 17 7M8 7h9v9" />
                </svg>
            </a>
        );
    }
    if (task.trelloError) {
        const sending = sendingTrelloId === task.id;
        return (
            <span className="flex min-w-0 items-center gap-2 text-[13px]">
                <span title={task.trelloError} className="max-w-[360px] truncate text-danger">
                    Not sent to Trello: {task.trelloError}
                </span>
                {canManage && (
                    <button
                        type="button"
                        onClick={() => onRetryTrello(task)}
                        disabled={sending}
                        aria-label={`Retry sending “${task.title}” to Trello`}
                        className="shrink-0 font-semibold text-accent hover:text-accent-hover hover:underline disabled:opacity-60"
                    >
                        {sending ? "Sending…" : "Retry"}
                    </button>
                )}
            </span>
        );
    }
    return null;
}

type TasksTableProps = TaskActions & {
    tasks: ApiTask[];
    // In "By member" the assignee is the section; in "By meeting" the meeting is
    hide?: "assignee" | "meeting";
    // Accessible name of the table
    label: string;
};

function menuItems(task: ApiTask, { onEdit, onSetStatus, canManage, canSetStatus }: TaskActions): ActionsMenuItem[] {
    const items: ActionsMenuItem[] = [];
    if (canSetStatus(task)) {
        if (task.status !== "in_progress") items.push({ label: "Mark as in progress", onSelect: () => onSetStatus(task, "in_progress") });
        if (task.status !== "done") items.push({ label: "Mark as done", onSelect: () => onSetStatus(task, "done") });
    }
    if (canManage) items.push({ label: "Edit", onSelect: () => onEdit(task) });
    items.push({ label: "Open meeting", href: `/meetings/${task.meeting.id}` });
    return items;
}

// The task rows, shared by the 3 views (scrolls horizontally on small screens)
export default function TasksTable({ tasks, hide, label, ...actions }: TasksTableProps) {
    return (
        <div className="overflow-x-auto">
            <table aria-label={label} className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                    <tr className="border-b border-line bg-subtle text-[13px] font-bold text-muted">
                        <th scope="col" className="px-5 py-3">Task</th>
                        {hide !== "assignee" && <th scope="col" className="w-[200px] px-5 py-3">Assignee</th>}
                        <th scope="col" className="w-[120px] px-5 py-3">Due date</th>
                        <th scope="col" className="w-[130px] px-5 py-3">Status</th>
                        <th scope="col" className="w-[64px] px-5 py-3">
                            <span className="sr-only">Actions</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {tasks.map((task) => (
                        <tr key={task.id} className="border-b border-line last:border-b-0">
                            <td className="px-5 py-3.5">
                                <button
                                    type="button"
                                    onClick={() => actions.onOpen(task)}
                                    className={`text-left text-[15px] font-bold text-ink hover:text-accent hover:underline ${task.status === "done" ? "text-muted line-through" : ""}`}
                                >
                                    {task.title}
                                </button>
                                {hide !== "meeting" && <div className="text-[13px] text-muted">{task.meeting.title}</div>}
                                {(task.trelloCardUrl || task.trelloError || task.notifiedAt || task.notifyError) && (
                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <TrelloCell task={task} onRetryTrello={actions.onRetryTrello} sendingTrelloId={actions.sendingTrelloId} canManage={actions.canManage} />
                                        <EmailCell task={task} onResendEmail={actions.onResendEmail} notifyingId={actions.notifyingId} canManage={actions.canManage} />
                                    </div>
                                )}
                            </td>
                            {hide !== "assignee" && (
                                <td className="px-5 py-3.5">
                                    <Assignee task={task} />
                                </td>
                            )}
                            <td className="px-5 py-3.5">
                                <DueDate task={task} />
                            </td>
                            <td className="px-5 py-3.5">
                                <TaskStatusBadge status={task.status} />
                            </td>
                            <td className="px-5 py-3.5 text-right">
                                <ActionsMenu title={task.title} items={menuItems(task, actions)} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
