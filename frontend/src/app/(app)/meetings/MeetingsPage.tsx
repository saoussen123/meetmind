"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import DeleteMeetingModal from "@/components/meetings/DeleteMeetingModal";
import EditMeetingModal from "@/components/meetings/EditMeetingModal";
import MeetingsTable, { type MeetingsFilter } from "@/components/meetings/MeetingsTable";
import StatCard from "@/components/meetings/StatCard";
import { ApiError, getMeetings } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { notifyMeetingsChanged, toMeetingRow } from "@/lib/meetings";
import type { ApiMeeting } from "@/types";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; meetings: ApiMeeting[] };

const plusIcon = (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
    </svg>
);

// Reads ?status= on the client (the dashboard's "View all" link), without useSearchParams/Suspense
const FILTERS: MeetingsFilter[] = ["all", "processing", "to_review", "done"];
const noSubscribe = () => () => {};
const getInitialFilter = (): MeetingsFilter => {
    const status = new URLSearchParams(window.location.search).get("status");
    return FILTERS.find((f) => f === status) ?? "all";
};
const getServerFilter = (): MeetingsFilter => "all";

export default function MeetingsPage() {
    const router = useRouter();
    // New meeting, edit and delete belong to the project manager
    const { isManager } = useWorkspace();
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const [editing, setEditing] = useState<ApiMeeting | null>(null);
    const [deleting, setDeleting] = useState<ApiMeeting | null>(null);
    // "Meeting updated." / "Meeting deleted.", hidden after a few seconds
    const [message, setMessage] = useState("");
    const initialFilter = useSyncExternalStore(noSubscribe, getInitialFilter, getServerFilter);

    useEffect(() => {
        let cancelled = false;

        getMeetings()
            .then((meetings) => {
                if (!cancelled) setState({ status: "ready", meetings });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                // Expired session: same behaviour as AuthGuard
                if (error instanceof ApiError && error.status === 401) {
                    clearSession();
                    router.replace("/login");
                    return;
                }
                setState({
                    status: "error",
                    message: error instanceof ApiError ? error.message : "Something went wrong. Please try again.",
                });
            });

        return () => {
            cancelled = true;
        };
    }, [router, attempt]);

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(""), 4000);
        return () => clearTimeout(timer);
    }, [message]);

    // Expired session during an edit / delete
    function logout() {
        clearSession();
        router.replace("/login");
    }

    // Changes the list in place (no reload); the stat cards are computed from it
    function updateList(change: (meetings: ApiMeeting[]) => ApiMeeting[]) {
        setState((current) => (current.status === "ready" ? { status: "ready", meetings: change(current.meetings) } : current));
        notifyMeetingsChanged(); // sidebar badge
    }

    const meetings = state.status === "ready" ? state.meetings : [];
    const findMeeting = (id: string) => meetings.find((m) => m.id === id) ?? null;
    const total = meetings.length;
    const processing = meetings.filter((m) => m.status === "processing").length;
    const toReview = meetings.filter((m) => m.status === "to_review").length;
    const rows = meetings.map(toMeetingRow);
    // Sum of the tasks already sent ("4 sent" → 4) on finished meetings
    const tasksSent = rows
        .filter((m) => m.status === "done" && m.tasksLabel)
        .reduce((sum, m) => sum + (parseInt(m.tasksLabel ?? "", 10) || 0), 0);

    return (
        <div className="flex flex-col gap-6">
            {/* ===== Page header ===== */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="page-title">Meetings</h1>
                    <p className="page-subtitle">
                        {isManager ? "Record a meeting to generate the summary and the tasks." : "The meetings of this workspace, their summaries and tasks."}
                    </p>
                </div>

                {isManager && (
                    <Link href="/meetings/new" className="btn-primary">
                        {plusIcon}
                        New meeting
                    </Link>
                )}
            </div>

            {/* ===== Stats ===== */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Meetings" value={total} />
                <StatCard label="Processing" value={processing} />
                <StatCard label="To review" value={toReview} valueClassName="text-status-review-text" />
                <StatCard label="Tasks sent" value={tasksSent} valueClassName="text-status-done-text" />
            </div>

            {/* Announced to screen readers; empty most of the time */}
            <p role="status" className={message ? "rounded-btn bg-status-done-bg px-4 py-2.5 text-sm font-medium text-status-done-text" : "sr-only"}>
                {message}
            </p>

            {state.status === "loading" && (
                <div className="card px-5 py-10 text-center">
                    <p role="status" className="text-[15px] text-muted">
                        Loading your meetings…
                    </p>
                </div>
            )}

            {state.status === "error" && (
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
            )}

            {state.status === "ready" &&
                (total === 0 ? (
                    <div className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
                        <p className="text-[17px] font-bold text-ink">No meetings yet</p>
                        <p className="max-w-[420px] text-[15px] text-muted">
                            {isManager
                                ? "Record your first meeting: the summary and the tasks will appear here once it is processed."
                                : "The meetings recorded by the project manager will appear here."}
                        </p>
                        {isManager && (
                            <Link href="/meetings/new" className="btn-outline mt-2">
                                {plusIcon}
                                New meeting
                            </Link>
                        )}
                    </div>
                ) : (
                    <MeetingsTable
                        meetings={rows}
                        initialFilter={initialFilter}
                        onEdit={(id) => setEditing(findMeeting(id))}
                        onDelete={(id) => setDeleting(findMeeting(id))}
                    />
                ))}

            <EditMeetingModal
                meeting={editing}
                onClose={() => setEditing(null)}
                onUnauthorized={logout}
                onSaved={(saved) => {
                    setEditing(null);
                    updateList((list) => list.map((m) => (m.id === saved.id ? { ...m, ...saved } : m)));
                    setMessage("Meeting updated.");
                }}
            />
            <DeleteMeetingModal
                meeting={deleting}
                onClose={() => setDeleting(null)}
                onUnauthorized={logout}
                onDeleted={(deleted) => {
                    setDeleting(null);
                    updateList((list) => list.filter((m) => m.id !== deleted.id));
                    setMessage("Meeting deleted.");
                }}
            />
        </div>
    );
}
