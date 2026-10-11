import Link from "next/link";
import StatCard from "@/components/meetings/StatCard";
import MeetingsTable from "@/components/meetings/MeetingsTable";
import { mockMeetings } from "@/lib/mock-meetings";

export default function MeetingsPage() {
    const total = mockMeetings.length;
    const processing = mockMeetings.filter((m) => m.status === "processing").length;
    const toReview = mockMeetings.filter((m) => m.status === "to_review").length;
    // Sum of the tasks already sent ("4 sent" → 4) on finished meetings
    const tasksSent = mockMeetings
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
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M12 5v14M5 12h14" />
                    </svg>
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

            <MeetingsTable />
        </div>
    );
}
