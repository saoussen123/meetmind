"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/components/layout/AuthGuard";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import StatCard from "@/components/meetings/StatCard";
import { AssigneeAvatar } from "@/components/tasks/Assignee";
import EditTaskModal from "@/components/tasks/EditTaskModal";
import TaskDetailsModal from "@/components/tasks/TaskDetailsModal";
import TasksTable, { type TaskActions } from "@/components/tasks/TasksTable";
import TasksToolbar from "@/components/tasks/TasksToolbar";
import { ApiError, getTasks, getTasksSummary, notifyTask, sendTaskToTrello, updateTask } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { formatFullDate, plural } from "@/lib/dates";
import { groupByMeeting, groupByMember, isOverdue, parseTasksView, type TasksView } from "@/lib/tasks";
import type { ApiTask, ApprovedTaskStatus, TasksSummary } from "@/types";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; tasks: ApiTask[]; summary: TasksSummary };

const STATUS_LABELS: Record<ApprovedTaskStatus, string> = { todo: "to do", in_progress: "in progress", done: "done" };

export default function TasksPage() {
    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h1 className="page-title">Tasks</h1>
                <p className="page-subtitle">All the tasks approved in the meetings of this workspace.</p>
            </div>
            {/* useSearchParams (?view=) needs a Suspense boundary */}
            <Suspense fallback={<LoadingCard />}>
                <TasksContent />
            </Suspense>
        </div>
    );
}

function LoadingCard() {
    return (
        <div className="card px-5 py-10 text-center">
            <p role="status" className="text-[15px] text-muted">
                Loading your tasks…
            </p>
        </div>
    );
}

function TasksContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const view = parseTasksView(searchParams.get("view"));

    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<ApprovedTaskStatus | "all">("all");
    const [overdueOnly, setOverdueOnly] = useState(false);
    const user = useCurrentUser();
    const { role, isManager } = useWorkspace();
    // A member starts on their own tasks; the page is remounted when the workspace changes
    const [mine, setMine] = useState(role === "member");
    const [selected, setSelected] = useState<ApiTask | null>(null);
    const [editing, setEditing] = useState<ApiTask | null>(null);
    // "Task marked as done." or an error, hidden after a few seconds
    const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
    const [sendingTrelloId, setSendingTrelloId] = useState<string | null>(null);
    const [notifyingId, setNotifyingId] = useState<string | null>(null);

    function handleUnauthorized() {
        clearSession();
        router.replace("/login");
    }

    useEffect(() => {
        let cancelled = false;
        Promise.all([getTasks(), getTasksSummary()])
            .then(([tasks, summary]) => {
                if (!cancelled) setState({ status: "ready", tasks, summary });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    clearSession();
                    router.replace("/login");
                    return;
                }
                setState({ status: "error", message: error instanceof ApiError ? error.message : "Something went wrong. Please try again." });
            });
        return () => {
            cancelled = true;
        };
    }, [router, attempt]);

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(null), 4000);
        return () => clearTimeout(timer);
    }, [message]);

    function changeView(next: TasksView) {
        const params = new URLSearchParams(searchParams.toString());
        if (next === "task") params.delete("view");
        else params.set("view", next);
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }

    // Replaces the row and re-reads the counters (the overdue count depends on the status and the date)
    function applySaved(saved: ApiTask) {
        setState((current) => (current.status === "ready" ? { ...current, tasks: current.tasks.map((t) => (t.id === saved.id ? saved : t)) } : current));
        setSelected((current) => (current?.id === saved.id ? saved : current));
        getTasksSummary()
            .then((summary) => setState((current) => (current.status === "ready" ? { ...current, summary } : current)))
            .catch(() => {});
    }

    async function setStatus(task: ApiTask, status: ApprovedTaskStatus) {
        try {
            applySaved(await updateTask(task.id, { status }));
            setMessage({ text: `“${task.title}” marked as ${STATUS_LABELS[status]}.`, error: false });
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                handleUnauthorized();
                return;
            }
            setMessage({ text: error instanceof ApiError ? error.message : "Something went wrong. Please try again.", error: true });
        }
    }

    // POST /trello/tasks/:id/send: the row comes back with its card, or with the new error
    async function retryTrello(task: ApiTask) {
        setSendingTrelloId(task.id);
        try {
            const saved = await sendTaskToTrello(task.id);
            applySaved(saved);
            setMessage(
                saved.trelloCardUrl
                    ? { text: `“${task.title}” sent to Trello.`, error: false }
                    : { text: saved.trelloError ?? "The task could not be sent to Trello.", error: true },
            );
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                handleUnauthorized();
                return;
            }
            setMessage({ text: error instanceof ApiError ? error.message : "Something went wrong. Please try again.", error: true });
        } finally {
            setSendingTrelloId(null);
        }
    }

    // POST /tasks/:id/notify: the row comes back emailed, or with the new error
    async function resendEmail(task: ApiTask) {
        setNotifyingId(task.id);
        try {
            const saved = await notifyTask(task.id);
            applySaved(saved);
            setMessage(
                saved.notifiedAt
                    ? { text: `Email sent to ${saved.assigneeName ?? saved.assigneeEmail ?? "the assignee"}.`, error: false }
                    : { text: saved.notifyError ?? "The email could not be sent.", error: true },
            );
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                handleUnauthorized();
                return;
            }
            setMessage({ text: error instanceof ApiError ? error.message : "Something went wrong. Please try again.", error: true });
        } finally {
            setNotifyingId(null);
        }
    }

    const actions: TaskActions = {
        onRetryTrello: (task) => void retryTrello(task),
        sendingTrelloId,
        onResendEmail: (task) => void resendEmail(task),
        notifyingId,
        onOpen: setSelected,
        onEdit: (task) => {
            setSelected(null);
            setEditing(task);
        },
        onSetStatus: (task, status) => void setStatus(task, status),
        canManage: isManager,
        // Same rule as PATCH /tasks/:id: a member moves only the tasks assigned to them, an viewer none
        canSetStatus: (task) => isManager || (role === "member" && task.assigneeUserId === user.id),
    };

    if (state.status === "loading") return <LoadingCard />;

    if (state.status === "error") {
        return (
            <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <p className="text-[15px] font-medium text-danger">{state.message}</p>
                <button
                    type="button"
                    onClick={() => {
                        setState({ status: "loading" });
                        setAttempt((n) => n + 1);
                    }}
                    className="btn-outline"
                >
                    Retry
                </button>
            </div>
        );
    }

    const { tasks, summary } = state;
    const query = search.trim().toLowerCase();
    const visible = tasks.filter(
        (t) =>
            (!mine || t.assigneeUserId === user.id) &&
            (statusFilter === "all" || t.status === statusFilter) &&
            (!overdueOnly || isOverdue(t)) &&
            t.title.toLowerCase().includes(query),
    );

    return (
        <>
            {/* ===== Counters ===== */}
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <StatCard label="To do" value={summary.todo} />
                <StatCard label="In progress" value={summary.inProgress} />
                <StatCard label="Done" value={summary.done} />
                <StatCard label="Overdue" value={summary.overdue} valueClassName="text-danger" />
            </div>

            {tasks.length === 0 ? (
                <div className="card flex flex-col items-center gap-4 px-6 py-12 text-center">
                    <p className="text-[15px] text-muted">No tasks yet. Approved tasks from your meetings will appear here.</p>
                    <Link href="/meetings" className="btn-outline">
                        Go to meetings
                    </Link>
                </div>
            ) : (
                <>
                    <TasksToolbar
                        search={search}
                        onSearchChange={setSearch}
                        status={statusFilter}
                        onStatusChange={setStatusFilter}
                        overdueOnly={overdueOnly}
                        onOverdueOnlyChange={setOverdueOnly}
                        view={view}
                        onViewChange={changeView}
                        mine={mine}
                        onMineChange={setMine}
                    />

                    <p role="status" className={message ? `text-sm font-medium ${message.error ? "text-danger" : "text-status-done-text"}` : "sr-only"}>
                        {message?.text}
                    </p>

                    {visible.length === 0 ? (
                        <div className="card px-6 py-10 text-center">
                            <p className="text-[15px] text-muted">
                                {mine && !search && statusFilter === "all" && !overdueOnly ? "No task is assigned to you in this workspace." : "No tasks match these filters."}
                            </p>
                        </div>
                    ) : view === "member" ? (
                        groupByMember(visible).map((group) => (
                            <section key={group.key} aria-label={group.assignee ?? "Unassigned"} className="card overflow-hidden">
                                <header className="flex items-center gap-2.5 px-5 py-3.5">
                                    {group.assignee ? <AssigneeAvatar name={group.assignee} /> : null}
                                    <h2 className={`text-base font-bold ${group.assignee ? "text-ink" : "text-muted"}`}>{group.assignee ?? "Unassigned"}</h2>
                                    <span className="text-sm text-muted">· {plural(group.tasks.length, "task")}</span>
                                </header>
                                <TasksTable tasks={group.tasks} hide="assignee" label={`Tasks of ${group.assignee ?? "nobody"}`} {...actions} />
                            </section>
                        ))
                    ) : view === "meeting" ? (
                        groupByMeeting(visible).map((group) => (
                            <section key={group.key} aria-label={group.meeting.title} className="card overflow-hidden">
                                <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3.5">
                                    <div className="flex flex-wrap items-baseline gap-x-2.5">
                                        <h2 className="text-base font-bold text-ink">{group.meeting.title}</h2>
                                        <span className="font-mono text-[13px] text-muted">{formatFullDate(group.meeting.date)}</span>
                                        <span className="text-sm text-muted">· {plural(group.tasks.length, "task")}</span>
                                    </div>
                                    <Link href={`/meetings/${group.meeting.id}`} className="text-sm font-bold whitespace-nowrap">
                                        Open meeting →
                                    </Link>
                                </header>
                                <TasksTable tasks={group.tasks} hide="meeting" label={`Tasks of ${group.meeting.title}`} {...actions} />
                            </section>
                        ))
                    ) : (
                        <div className="card overflow-hidden">
                            <TasksTable tasks={visible} label="Tasks" {...actions} />
                            <div className="border-t border-line px-5 py-3.5 font-mono text-xs text-muted">
                                {visible.length === tasks.length ? plural(tasks.length, "task") : `${visible.length} of ${plural(tasks.length, "task")}`}
                            </div>
                        </div>
                    )}
                </>
            )}

            <TaskDetailsModal task={selected} onClose={() => setSelected(null)} onEdit={isManager ? actions.onEdit : undefined} />
            <EditTaskModal
                task={editing}
                onClose={() => setEditing(null)}
                onSaved={(saved) => {
                    setEditing(null);
                    applySaved(saved);
                    setMessage({ text: "Task updated.", error: false });
                }}
                onUnauthorized={handleUnauthorized}
            />
        </>
    );
}
