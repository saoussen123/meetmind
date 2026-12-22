"use client";

import Link from "next/link";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import CardHeader from "@/components/dashboard/CardHeader";
import MeetingsTable from "@/components/meetings/MeetingsTable";
import type { Meeting } from "@/types";

// The user's 5 newest meetings, any status (GET /dashboard/summary → recentMeetings)
export default function RecentMeetings({ meetings }: { meetings: Meeting[] }) {
    const { isManager } = useWorkspace();
    return (
        <section aria-labelledby="recent-meetings-title" className="card overflow-hidden">
            <CardHeader id="recent-meetings-title" title="Recent meetings" linkLabel="See all →" linkHref="/meetings" />

            {meetings.length === 0 ? (
                <div className="flex flex-col items-center gap-3 border-t border-line px-6 py-8 text-center">
                    <p className="text-[15px] text-muted">No meetings yet</p>
                    {isManager && (
                        <Link href="/meetings/new" className="btn-outline h-10 px-4">
                            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                <path d="M12 5v14M5 12h14" />
                            </svg>
                            New meeting
                        </Link>
                    )}
                </div>
            ) : (
                <MeetingsTable meetings={meetings} variant="compact" />
            )}
        </section>
    );
}
