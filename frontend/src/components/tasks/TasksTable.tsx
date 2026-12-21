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
};

type TasksTableProps = TaskActions & {
    tasks: ApiTask[];
    // In "By member" the assignee is the section; in "By meeting" the meeting is
    hide?: "assignee" | "meeting";
    // Accessible name of the table
    label: string;
};

function menuItems(task: ApiTask, { onEdit, onSetStatus }: TaskActions): ActionsMenuItem[] {
    const items: ActionsMenuItem[] = [];
    if (task.status !== "in_progress") items.push({ label: "Mark as in progress", onSelect: () => onSetStatus(task, "in_progress") });
    if (task.status !== "done") items.push({ label: "Mark as done", onSelect: () => onSetStatus(task, "done") });
    items.push({ label: "Edit", onSelect: () => onEdit(task) });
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
                                    className={`text-left text-[15px] font-bold text-ink hover:text-violet hover:underline ${task.status === "done" ? "text-muted line-through" : ""}`}
                                >
                                    {task.title}
                                </button>
                                {hide !== "meeting" && <div className="text-[13px] text-muted">{task.meeting.title}</div>}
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
