"use client";

import Link from "next/link";
import RecentMeetings from "@/components/dashboard/RecentMeetings";
import ReviewQueue from "@/components/dashboard/ReviewQueue";
import TrelloActivity from "@/components/dashboard/TrelloActivity";
import UpcomingDeadlines from "@/components/dashboard/UpcomingDeadlines";
import { useCurrentUser } from "@/components/layout/AuthGuard";
import StatCard from "@/components/meetings/StatCard";
import { daysFromToday, greeting, plural } from "@/lib/dates";
import { mockDashboardSummary, mockTasks, mockTrelloBoard, mockTrelloCards } from "@/lib/mock-dashboard";
import { meetingsToReview, mockMeetings } from "@/lib/mock-meetings";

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

export default function DashboardPage() {
    const user = useCurrentUser();
    const firstName = user.firstName || user.email.split("@")[0];

    // Everything below is computed from the mock data
    const reviewCount = meetingsToReview.length;
    const tasksToValidate = meetingsToReview.reduce((sum, m) => sum + (m.taskCount ?? 0), 0);
    const openTasks = mockTasks
        .filter((task) => task.status !== "done")
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const dueThisWeek = openTasks.filter((task) => daysFromToday(task.dueDate) <= 7).length;
    const overdueTasks = openTasks.filter((task) => daysFromToday(task.dueDate) < 0).length;
    const trelloCards = [...mockTrelloCards].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const { meetingsThisMonth, meetingsLastMonth, tasksInProgress } = mockDashboardSummary;
    const monthDelta = meetingsThisMonth - meetingsLastMonth;
    const recentMeetings = mockMeetings.slice(0, 5);

    return (
        <div className="flex flex-col gap-6">
            {/* ===== Header ===== */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="page-title">
                        {greeting()}, {firstName}
                    </h1>
                    <p className="page-subtitle">
                        <strong className="font-bold text-ink">{plural(reviewCount, "meeting")}</strong>{" "}
                        {reviewCount === 1 ? "is" : "are"} waiting for your review · {plural(dueThisWeek, "task")}{" "}
                        {dueThisWeek === 1 ? "is" : "are"} due this week
                    </p>
                </div>

                <Link href="/meetings/new" className="btn-primary text-white hover:text-white">
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M12 5v14M5 12h14" />
                    </svg>
                    New meeting
                </Link>
            </div>

            {/* ===== Stats ===== */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Meetings this month"
                    value={meetingsThisMonth}
                    hint={`${monthDelta >= 0 ? "+" : ""}${monthDelta} vs last month`}
                    icon={
                        <svg {...iconProps}>
                            <rect x="9" y="3" width="6" height="11" rx="3" />
                            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                        </svg>
                    }
                />
                <StatCard
                    label="Tasks to validate"
                    value={tasksToValidate}
                    hint={`in ${plural(reviewCount, "meeting")}`}
                    iconClassName="bg-status-review-bg text-status-review-dot"
                    icon={
                        <svg {...iconProps}>
                            <path d="M5 12l5 5L20 7" />
                        </svg>
                    }
                />
                <StatCard
                    label="Tasks in progress"
                    value={tasksInProgress}
                    hint="synced to Trello"
                    iconClassName="bg-sky-soft text-sky"
                    icon={
                        <svg {...iconProps}>
                            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                            <path d="M21 3v6h-6" />
                        </svg>
                    }
                />
                <StatCard
                    label="Overdue tasks"
                    value={overdueTasks}
                    hint="past their due date"
                    iconClassName="bg-status-error-bg text-status-error-text"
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
                    <ReviewQueue meetings={meetingsToReview} />
                    <RecentMeetings meetings={recentMeetings} />
                </div>
                <div className="flex min-w-0 flex-col gap-6">
                    <UpcomingDeadlines tasks={openTasks} />
                    <TrelloActivity board={mockTrelloBoard} cards={trelloCards} meetings={mockMeetings} />
                </div>
            </div>
        </div>
    );
}
