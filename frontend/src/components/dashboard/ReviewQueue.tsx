import Link from "next/link";
import CardHeader from "@/components/dashboard/CardHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatRelativeDateTime, plural } from "@/lib/dates";
import type { Meeting } from "@/types";

type ReviewQueueProps = {
    meetings: Meeting[]; // the newest 5 meetings to review
    count: number; // all the meetings to review (may be more than the list)
};

export default function ReviewQueue({ meetings, count }: ReviewQueueProps) {
    return (
        <section aria-labelledby="review-queue-title" className="card">
            <CardHeader
                id="review-queue-title"
                title="Needs your review"
                count={count}
                linkLabel="View all"
                linkHref="/meetings?status=to_review"
            />

            {meetings.length === 0 ? (
                <p className="border-t border-line px-6 py-8 text-center text-muted">Nothing to review right now</p>
            ) : (
                <ul>
                    {meetings.map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-6 py-4">
                            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-violet-soft text-violet">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="9" y="3" width="6" height="11" rx="3" />
                                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                                </svg>
                            </span>

                            {/* min width: on narrow screens the badge + button wrap below instead of squeezing the text */}
                            <div className="min-w-[13rem] flex-1">
                                <h3 className="text-base font-bold text-ink">{m.title}</h3>
                                <p className="text-[15px] text-muted">
                                    {formatRelativeDateTime(m.startedAt)}
                                    {m.duration && (
                                        <>
                                            {" · "}
                                            <span className="font-mono text-sm">{m.duration}</span>
                                        </>
                                    )}
                                    {m.taskCount !== null && ` · ${plural(m.taskCount, "task")}`}
                                    {m.decisionCount !== null && ` · ${plural(m.decisionCount, "decision")} proposed`}
                                </p>
                            </div>

                            <div className="flex items-center gap-4">
                                <StatusBadge status={m.status} />
                                <Link
                                    href={`/meetings/${m.id}/review`}
                                    aria-label={`Review ${m.title}`}
                                    className="btn-outline h-10 px-4 hover:text-aubergine"
                                >
                                    Review
                                </Link>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
