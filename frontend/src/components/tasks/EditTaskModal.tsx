"use client";

import { useId, useState } from "react";
import Modal from "@/components/ui/Modal";
import { ApiError, updateTask } from "@/lib/api";
import { TASK_STATUS_FILTERS } from "@/lib/tasks";
import type { ApiTask, ApprovedTaskStatus } from "@/types";

type EditTaskModalProps = {
    task: ApiTask | null; // null = closed
    onClose: () => void;
    onSaved: (task: ApiTask) => void;
    // 401: the page sends the user back to /login
    onUnauthorized: () => void;
};

export default function EditTaskModal({ task, onClose, onSaved, onUnauthorized }: EditTaskModalProps) {
    return (
        <Modal open={task !== null} onClose={onClose} title="Edit task">
            {/* Remounted for each task, so the form starts from its current values */}
            {task && <EditForm key={task.id} task={task} onClose={onClose} onSaved={onSaved} onUnauthorized={onUnauthorized} />}
        </Modal>
    );
}

const STATUS_OPTIONS = TASK_STATUS_FILTERS.filter((f) => f.value !== "all") as { value: ApprovedTaskStatus; label: string }[];

function EditForm({ task, onClose, onSaved, onUnauthorized }: { task: ApiTask } & Omit<EditTaskModalProps, "task">) {
    const id = useId();
    const [title, setTitle] = useState(task.title);
    const [assigneeName, setAssigneeName] = useState(task.assigneeName ?? "");
    const [assigneeEmail, setAssigneeEmail] = useState(task.assigneeEmail ?? "");
    const [dueDate, setDueDate] = useState(task.dueDate ?? "");
    const [status, setStatus] = useState<ApprovedTaskStatus>(task.status);
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!title.trim()) {
            setError("A task needs a title.");
            return;
        }

        setError("");
        setIsSaving(true);
        try {
            // An emptied field clears the value
            const saved = await updateTask(task.id, {
                title: title.trim(),
                assigneeName: assigneeName.trim() || null,
                assigneeEmail: assigneeEmail.trim() || null,
                dueDate: dueDate || null,
                status,
            });
            onSaved(saved);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setIsSaving(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                    <label htmlFor={`${id}-title`} className="label">Title *</label>
                    <input
                        id={`${id}-title`}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                        maxLength={300}
                        aria-invalid={Boolean(error) && !title.trim()}
                        className="input"
                    />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <label htmlFor={`${id}-assignee`} className="label">Assignee</label>
                        <input id={`${id}-assignee`} value={assigneeName} onChange={(e) => setAssigneeName(e.target.value)} maxLength={200} placeholder="Unassigned" className="input" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor={`${id}-email`} className="label">Assignee email</label>
                        <input id={`${id}-email`} type="email" value={assigneeEmail} onChange={(e) => setAssigneeEmail(e.target.value)} maxLength={254} className="input" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor={`${id}-due`} className="label">Due date</label>
                        <input id={`${id}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="input" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor={`${id}-status`} className="label">Status</label>
                        <select id={`${id}-status`} value={status} onChange={(e) => setStatus(e.target.value as ApprovedTaskStatus)} className="input">
                            {STATUS_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {error && (
                <p role="alert" className="rounded-btn bg-status-error-bg px-4 py-2.5 text-sm font-medium text-status-error-text">
                    {error}
                </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                <button type="button" onClick={onClose} className="btn-outline">
                    Cancel
                </button>
                <button type="submit" disabled={isSaving} className="btn-primary disabled:opacity-60">
                    {isSaving ? "Saving…" : "Save changes"}
                </button>
            </div>
        </form>
    );
}
