"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import SourceQuote from "@/components/meetings/SourceQuote";
import TaskDetails from "@/components/meetings/TaskDetails";
import TaskStatusBadge from "@/components/meetings/TaskStatusBadge";
import { ApiError, getMeetingResults } from "@/lib/api";
import { plural } from "@/lib/dates";
import type { ApiMeeting, MeetingResults as Results, MeetingTask } from "@/types";

// Approved tasks first (in the AI's order), the rejected ones last
const byReviewOutcome = (a: MeetingTask, b: MeetingTask) => Number(a.status === "rejected") - Number(b.status === "rejected") || a.position - b.position;

// Summary, decisions and tasks of a meeting in "to_review" (proposals) or "done" (final tasks)
export default function MeetingResults({ meeting }: { meeting: ApiMeeting }) {
    const [results, setResults] = useState<Results | null>(null);
    const [error, setError] = useState("");
    const toReview = meeting.status === "to_review";
    // Only the project manager approves or rejects the proposals
    const { isManager } = useWorkspace();

    useEffect(() => {
        let cancelled = false;
        getMeetingResults(meeting.id)
            .then((data) => {
                if (!cancelled) setResults(data);
            })
            .catch((err: unknown) => {
                if (!cancelled) setError(err instanceof ApiError ? err.message : "The results could not be loaded.");
            });
        return () => {
            cancelled = true;
        };
    }, [meeting.id, meeting.status]);

    if (error) {
        return (
            <p role="alert" className="card px-5 py-4 text-[15px] font-medium text-danger">
                {error}
            </p>
        );
    }
    if (!results) {
        return (
            <div className="card px-5 py-8 text-center">
                <p role="status" className="text-[15px] text-muted">
                    Loading the results…
                </p>
            </div>
        );
    }

    const tasks = [...results.tasks].sort(byReviewOutcome);

    return (
        <div className="flex flex-col gap-6">
            {toReview && (
                <div className="card flex flex-wrap items-center justify-between gap-4 border-status-review-dot/40 bg-status-review-bg px-6 py-4">
                    <p className="text-[15px] text-status-review-text">
                        <strong className="font-bold">{plural(tasks.length, "task")}</strong> proposed by the AI.{" "}
                        {isManager ? "Nothing is saved until you review them." : "The project manager reviews them before they are saved."}
                    </p>
                    {isManager && (
                        <Link href={`/meetings/${meeting.id}/review`} className="btn-primary">
                            Review tasks
                        </Link>
                    )}
                </div>
            )}

            {results.summary && (
                <section aria-labelledby="summary-title" className="card flex flex-col gap-3 p-6 sm:p-7">
                    <h2 id="summary-title" className="text-lg font-bold text-ink">
                        Summary
                    </h2>
                    <p className="text-[15px] leading-relaxed text-ink">{results.summary}</p>
                </section>
            )}

            <section aria-labelledby="decisions-title" className="card flex flex-col gap-4 p-6 sm:p-7">
                <h2 id="decisions-title" className="text-lg font-bold text-ink">
                    Decisions
                </h2>
                {results.decisions.length === 0 ? (
                    <p className="text-[15px] text-muted">No decision was found in this meeting.</p>
                ) : (
                    <ul className="flex flex-col gap-4">
                        {results.decisions.map((decision) => (
                            <li key={decision.id} className="flex flex-col gap-1.5">
                                <p className="text-[15px] font-semibold text-ink">{decision.text}</p>
                                <SourceQuote>{decision.sourceQuote}</SourceQuote>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section aria-labelledby="tasks-title" className="card flex flex-col gap-4 p-6 sm:p-7">
                <h2 id="tasks-title" className="text-lg font-bold text-ink">
                    {toReview ? "Proposed tasks" : "Tasks"}
                </h2>
                {tasks.length === 0 ? (
                    <p className="text-[15px] text-muted">No task was found in this meeting.</p>
                ) : (
                    <ul className="flex flex-col divide-y divide-line">
                        {tasks.map((task) => (
                            <li key={task.id} className={`flex flex-col gap-1.5 py-4 first:pt-0 last:pb-0 ${task.status === "rejected" ? "opacity-60" : ""}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className={`text-base font-bold text-ink ${task.status === "rejected" ? "line-through" : ""}`}>{task.title}</h3>
                                    <TaskStatusBadge status={task.status} />
                                </div>
                                <TaskDetails task={task} />
                                <SourceQuote>{task.sourceQuote}</SourceQuote>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
