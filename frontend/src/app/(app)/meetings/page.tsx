"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StatCard from "@/components/meetings/StatCard";
import MeetingsTable from "@/components/meetings/MeetingsTable";
import { ApiError, getMeetings } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { toMeetingRow } from "@/lib/meetings";
import type { Meeting } from "@/lib/mock-meetings";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; meetings: Meeting[] };

const plusIcon = (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
    </svg>
);

export default function MeetingsPage() {
    const router = useRouter();
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;

        getMeetings()
            .then((meetings) => {
                if (!cancelled) setState({ status: "ready", meetings: meetings.map(toMeetingRow) });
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

    const meetings = state.status === "ready" ? state.meetings : [];
    const total = meetings.length;
    const processing = meetings.filter((m) => m.status === "processing").length;
    const toReview = meetings.filter((m) => m.status === "to_review").length;
    // Sum of the tasks already sent ("4 sent" → 4) on finished meetings
    const tasksSent = meetings
        .filter((m) => m.status === "done" && m.tasksLabel)
        .reduce((sum, m) => sum + (parseInt(m.tasksLabel ?? "", 10) || 0), 0);

    return (
        <div className="flex flex-col gap-6">
            {/* ===== Page header ===== */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="page-title">Meetings</h1>
                    <p className="page-subtitle">Upload a recording to generate the summary and the tasks.</p>
                </div>

                <Link href="/meetings/new" className="btn-primary text-white hover:text-white">
                    {plusIcon}
                    New meeting
                </Link>
            </div>

            {/* ===== Stats ===== */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Meetings" value={total} />
                <StatCard label="Processing" value={processing} />
                <StatCard label="To review" value={toReview} valueClassName="text-status-review-text" />
                <StatCard label="Tasks sent" value={tasksSent} valueClassName="text-status-done-text" />
            </div>

            {state.status === "loading" && (
                <div className="card px-5 py-10 text-center">
                    <p role="status" className="text-[15px] text-muted">
                        Loading your meetings…
                    </p>
                </div>
            )}

            {state.status === "error" && (
                <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <p className="text-[15px] font-medium text-status-error-text">{state.message}</p>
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
                            Record your first meeting: the summary and the tasks will appear here once it is processed.
                        </p>
                        <Link href="/meetings/new" className="btn-primary mt-2 text-white hover:text-white">
                            {plusIcon}
                            New meeting
                        </Link>
                    </div>
                ) : (
                    <MeetingsTable meetings={meetings} />
                ))}
        </div>
    );
}
