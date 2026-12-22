"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import RecentMeetings from "@/components/dashboard/RecentMeetings";
import ReviewQueue from "@/components/dashboard/ReviewQueue";
import TrelloActivity from "@/components/dashboard/TrelloActivity";
import UpcomingDeadlines from "@/components/dashboard/UpcomingDeadlines";
import { useCurrentUser } from "@/components/layout/AuthGuard";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import StatCard from "@/components/meetings/StatCard";
import { ApiError, getDashboardSummary, getTasks, getTasksSummary, getTrelloRecent } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { greeting, plural } from "@/lib/dates";
import { toMeetingRow } from "@/lib/meetings";
import type { ApiTask, DashboardSummary, TasksSummary, TrelloRecent } from "@/types";

// trello: null when GET /trello/recent failed (the rest of the dashboard still shows)
type DashboardData = { summary: DashboardSummary; tasksSummary: TasksSummary; tasks: ApiTask[]; trello: TrelloRecent | null };

type LoadState = { status: "loading" } | { status: "error"; message: string } | ({ status: "ready" } & DashboardData);

const iconProps = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
} as const;

// "+2 vs last month" · "−1 vs last month" · "same as last month"
function monthComparison(thisMonth: number, lastMonth: number): string {
    const delta = thisMonth - lastMonth;
    if (delta === 0) return "same as last month";
    return `${delta > 0 ? "+" : "−"}${Math.abs(delta)} vs last month`;
}

// "No meetings waiting for your review" · "1 meeting is waiting…" · "3 meetings are waiting…"
function reviewSubtitle(count: number): React.ReactNode {
    if (count === 0) return "No meetings waiting for your review";
    return (
        <>
            <strong className="font-bold text-ink">{plural(count, "meeting")}</strong> {count === 1 ? "is" : "are"} waiting for your review
        </>
    );
}

export default function DashboardPage() {
    const router = useRouter();
    const user = useCurrentUser();
    const { isManager } = useWorkspace();
    const firstName = user.firstName || user.email.split("@")[0];
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);

    // Fetched on every visit, so a meeting recorded a moment ago is already counted
    useEffect(() => {
        let cancelled = false;

        const trello = getTrelloRecent(5).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 401) throw error;
            return null;
        });

        Promise.all([getDashboardSummary(), getTasksSummary(), getTasks(), trello])
            .then(([summary, tasksSummary, tasks, trello]) => {
                if (!cancelled) setState({ status: "ready", summary, tasksSummary, tasks, trello });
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

    const summary = state.status === "ready" ? state.summary : null;
    const tasksSummary = state.status === "ready" ? state.tasksSummary : null;

    return (
        <div className="flex flex-col gap-6">
            {/* ===== Header ===== */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="page-title">
                        {greeting()}, {firstName}
                    </h1>
                    <p className="page-subtitle">
                        {summary ? (isManager ? reviewSubtitle(summary.toReviewCount) : `${plural(summary.meetingsThisMonth, "meeting")} this month`) : " " /* keeps the line height while loading */}
                    </p>
                </div>

                {isManager && (
                    <Link href="/meetings/new" className="btn-primary">
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M12 5v14M5 12h14" />
                        </svg>
                        New meeting
                    </Link>
                )}
            </div>

            {state.status === "loading" && (
                <div className="card px-5 py-10 text-center">
                    <p role="status" className="text-[15px] text-muted">
                        Loading your dashboard…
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

            {summary && tasksSummary && (
                <>
                    {/* ===== Stats ===== */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard
                            label="Meetings this month"
                            value={summary.meetingsThisMonth}
                            hint={monthComparison(summary.meetingsThisMonth, summary.meetingsLastMonth)}
                            icon={
                                <svg {...iconProps}>
                                    <rect x="9" y="3" width="6" height="11" rx="3" />
                                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                                </svg>
                            }
                        />
                        <StatCard
                            label="Tasks to validate"
                            value={summary.tasksToValidate}
                            hint={summary.toReviewCount > 0 ? `in ${plural(summary.toReviewCount, "meeting")}` : isManager ? "nothing waiting for your review" : "nothing waiting for review"}
                            iconClassName="bg-status-review-bg text-status-review-dot"
                            icon={
                                <svg {...iconProps}>
                                    <path d="M5 12l5 5L20 7" />
                                </svg>
                            }
                        />
                        <StatCard
                            label="Tasks in progress"
                            value={tasksSummary.inProgress}
                            hint={`${tasksSummary.todo} to do · ${tasksSummary.done} done`}
                            iconClassName="bg-primary text-on-primary"
                            icon={
                                <svg {...iconProps}>
                                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                                    <path d="M21 3v6h-6" />
                                </svg>
                            }
                        />
                        <StatCard
                            label="Overdue tasks"
                            value={tasksSummary.overdue}
                            valueClassName={tasksSummary.overdue > 0 ? "text-danger" : "text-ink"}
                            hint={tasksSummary.overdue > 0 ? "past their due date" : "nothing overdue"}
                            iconClassName="bg-danger-soft text-danger"
                            icon={
                                <svg {...iconProps}>
                                    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                                    <path d="M12 9v4M12 17h.01" />
                                </svg>
                            }
                        />
                    </div>

                    {/* ===== Two columns (stacked under 1024px) ===== */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                        <div className="flex min-w-0 flex-col gap-6">
                            <ReviewQueue meetings={summary.needsReview.map(toMeetingRow)} count={summary.toReviewCount} />
                            <RecentMeetings meetings={summary.recentMeetings.map(toMeetingRow)} />
                        </div>
                        <div className="flex min-w-0 flex-col gap-6">
                            <UpcomingDeadlines tasks={state.status === "ready" ? state.tasks : []} />
                            <TrelloActivity recent={state.status === "ready" ? state.trello : null} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
