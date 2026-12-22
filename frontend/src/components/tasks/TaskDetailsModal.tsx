import Link from "next/link";
import SourceQuote from "@/components/meetings/SourceQuote";
import TaskStatusBadge from "@/components/meetings/TaskStatusBadge";
import Assignee from "@/components/tasks/Assignee";
import DueDate from "@/components/tasks/DueDate";
import Modal from "@/components/ui/Modal";
import { formatFullDate } from "@/lib/dates";
import type { ApiTask } from "@/types";

type TaskDetailsModalProps = {
    task: ApiTask | null; // null = closed
    onClose: () => void;
    // Absent for a member / viewer: only the project manager edits a task
    onEdit?: (task: ApiTask) => void;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-1">
            <dt className="text-[13px] font-semibold text-muted">{label}</dt>
            <dd className="text-sm text-ink">{children}</dd>
        </div>
    );
}

export default function TaskDetailsModal({ task, onClose, onEdit }: TaskDetailsModalProps) {
    return (
        <Modal
            open={task !== null}
            onClose={onClose}
            title={task?.title ?? "Task"}
            footer={
                task && (
                    <>
                        <button type="button" onClick={onClose} className="btn-outline">
                            Close
                        </button>
                        {onEdit && (
                            <button type="button" onClick={() => onEdit(task)} className="btn-primary">
                                Edit task
                            </button>
                        )}
                    </>
                )
            }
        >
            {task && (
                <div className="flex flex-col gap-5">
                    <p className={`text-[15px] ${task.description ? "text-ink" : "text-muted"}`}>{task.description || "No description."}</p>

                    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field label="Assignee">
                            <Assignee task={task} />
                            {task.assigneeName && task.assigneeEmail && <span className="mt-0.5 block text-[13px] text-muted">{task.assigneeEmail}</span>}
                        </Field>
                        <Field label="Due date">
                            <DueDate task={task} />
                        </Field>
                        <Field label="Status">
                            <TaskStatusBadge status={task.status} />
                        </Field>
                        <Field label="Meeting">
                            <Link href={`/meetings/${task.meeting.id}`} className="font-semibold">
                                {task.meeting.title}
                            </Link>
                            <span className="block text-[13px] text-muted">{formatFullDate(task.meeting.date)}</span>
                        </Field>
                    </dl>

                    <div className="flex flex-col gap-2">
                        <h3 className="text-[13px] font-semibold text-muted">Said in the meeting</h3>
                        <SourceQuote>{task.sourceQuote}</SourceQuote>
                    </div>
                </div>
            )}
        </Modal>
    );
}
