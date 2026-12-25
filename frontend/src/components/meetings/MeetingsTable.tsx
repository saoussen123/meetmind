"use client";

import { useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import MeetingActionsMenu from "@/components/meetings/MeetingActionsMenu";
import StatusBadge, { type MeetingStatus } from "@/components/ui/StatusBadge";
import { formatFullDate, formatShortDate } from "@/lib/dates";
import type { Meeting } from "@/types";

export type MeetingsFilter = "all" | Extract<MeetingStatus, "processing" | "to_review" | "done">;

const filters: { value: MeetingsFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "processing", label: "Processing" },
    { value: "to_review", label: "To review" },
    { value: "done", label: "Done" },
];

type MeetingsTableProps = {
    // Rows from lib/meetings.ts → toMeetingRow (/meetings and the dashboard)
    meetings: Meeting[];
    // "compact": plain table for the dashboard (no card, toolbar, codes, actions or footer)
    variant?: "full" | "compact";
    // Full table: the filter selected first (e.g. from /meetings?status=to_review)
    initialFilter?: MeetingsFilter;
    // Full table: the row's actions menu (Open / Edit / Delete)
    onEdit?: (id: string) => void;
    onDelete?: (id: string) => void;
};

const muted = <span className="text-muted">—</span>;

// "3", or "3 proposed" while the meeting waits for its review
function TaskCount({ meeting }: { meeting: Meeting }) {
    if (meeting.taskCount === null) return muted;
    return (
        <>
            {meeting.taskCount}
            {meeting.status === "to_review" && <span className="text-muted"> proposed</span>}
        </>
    );
}

export default function MeetingsTable({ meetings: source, variant = "full", initialFilter = "all", onEdit, onDelete }: MeetingsTableProps) {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<MeetingsFilter>(initialFilter);
    // Review, edit and delete belong to the project manager: the others only open the meeting
    const { isManager } = useWorkspace();

    if (variant === "compact") {
        return <CompactTable meetings={source} />;
    }

    const query = search.trim().toLowerCase();
    const meetings = source.filter(
        (m) => (filter === "all" || m.status === filter) && m.title.toLowerCase().includes(query),
    );

    return (
        <div className="card">
            {/* ===== Toolbar: search + status filters ===== */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div className="relative w-full max-w-[340px]">
                    <label htmlFor="meeting-search" className="sr-only">
                        Search a meeting
                    </label>
                    <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                    >
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                    </svg>
                    <input
                        id="meeting-search"
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search a meeting"
                        className="input h-11 pl-10"
                    />
                </div>

                <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
                    {filters.map((f) => {
                        const active = filter === f.value;

                        return (
                            <button
                                key={f.value}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setFilter(f.value)}
                                className={`h-9 rounded-btn px-3.5 text-sm ${
                                    active
                                        ? "border-[1.5px] border-accent bg-accent-soft font-bold text-accent"
                                        : "border-[1.5px] border-line bg-surface font-semibold text-ink hover:bg-subtle"
                                }`}
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* ===== Table (scrolls horizontally on small screens) ===== */}
            <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                    <thead>
                        <tr className="border-b border-line bg-subtle text-[13px] font-bold text-muted">
                            <th scope="col" className="px-5 py-3">Meeting</th>
                            <th scope="col" className="px-5 py-3">Date</th>
                            <th scope="col" className="px-5 py-3">Duration</th>
                            <th scope="col" className="px-5 py-3">Status</th>
                            <th scope="col" className="px-5 py-3">Tasks</th>
                            <th scope="col" className="px-5 py-3">
                                <span className="sr-only">Actions</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {meetings.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-5 py-10 text-center text-muted">
                                    {source.length === 0 ? "No meetings yet." : "No meeting matches your search or filter."}
                                </td>
                            </tr>
                        ) : (
                            meetings.map((m) => (
                                <tr key={m.id} className="border-b border-line last:border-b-0">
                                    <td className="px-5 py-4">
                                        <div className="text-[15px] font-bold text-ink">{m.title}</div>
                                        <div className="font-mono text-xs text-muted">{m.code}</div>
                                    </td>
                                    <td className="px-5 py-4 font-mono text-[13px] whitespace-nowrap text-ink">{formatFullDate(m.startedAt)}</td>
                                    <td className="px-5 py-4 font-mono text-[13px] text-ink">{m.duration ?? muted}</td>
                                    <td className="px-5 py-4">
                                        <StatusBadge status={m.status} />
                                    </td>
                                    <td className="px-5 py-4 text-[15px] whitespace-nowrap text-ink">
                                        <TaskCount meeting={m} />
                                    </td>
                                    <td className="px-5 py-4 text-right">
                                        {onEdit && onDelete && isManager ? (
                                            <MeetingActionsMenu
                                                title={m.title}
                                                openHref={m.action === "review" ? `/meetings/${m.id}/review` : `/meetings/${m.id}`}
                                                openLabel={m.action === "review" ? "Review" : "Open"}
                                                onEdit={() => onEdit(m.id)}
                                                onDelete={() => onDelete(m.id)}
                                            />
                                        ) : (
                                            <Link
                                                href={m.action === "review" && isManager ? `/meetings/${m.id}/review` : `/meetings/${m.id}`}
                                                className="text-[15px] font-bold whitespace-nowrap text-ink no-underline hover:text-ink"
                                            >
                                                {m.action === "review" && isManager ? "Review →" : "Open →"}
                                            </Link>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* ===== Footer ===== */}
            <div className="flex items-center justify-between border-t border-line px-5 py-3.5 text-sm text-muted">
                <span className="font-mono text-xs">
                    {meetings.length === source.length ? `${source.length} meetings` : `${meetings.length} of ${source.length} meetings`}
                </span>
                <span>Page 1 of 1</span>
            </div>
        </div>
    );
}

function CompactTable({ meetings }: { meetings: Meeting[] }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left">
                <thead>
                    <tr className="border-y border-line bg-subtle text-xs font-bold tracking-wide text-muted uppercase">
                        <th scope="col" className="px-6 py-3">Meeting</th>
                        <th scope="col" className="px-6 py-3">Date</th>
                        <th scope="col" className="px-6 py-3">Duration</th>
                        <th scope="col" className="px-6 py-3">Tasks</th>
                        <th scope="col" className="px-6 py-3">Status</th>
                    </tr>
                </thead>
                <tbody>
                    {meetings.length === 0 ? (
                        <tr>
                            <td colSpan={5} className="px-6 py-8 text-center text-muted">
                                No meeting yet.
                            </td>
                        </tr>
                    ) : (
                        meetings.map((m) => (
                            <tr key={m.id} className="border-b border-line last:border-b-0">
                                <td className="px-6 py-4 text-[15px] font-bold">
                                    <Link href={`/meetings/${m.id}`} className="text-ink no-underline hover:text-ink hover:underline">
                                        {m.title}
                                    </Link>
                                </td>
                                <td className="px-6 py-4 text-[15px] whitespace-nowrap text-ink">{formatShortDate(m.startedAt)}</td>
                                <td className="px-6 py-4 font-mono text-[13px] text-ink">{m.duration ?? muted}</td>
                                <td className="px-6 py-4 text-[15px] whitespace-nowrap text-ink">
                                    <TaskCount meeting={m} />
                                </td>
                                <td className="px-6 py-4">
                                    <StatusBadge status={m.status} />
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}
