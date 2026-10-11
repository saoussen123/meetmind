import Link from "next/link";
import CardHeader from "@/components/dashboard/CardHeader";
import { timeAgo } from "@/lib/dates";
import type { Meeting } from "@/lib/mock-meetings";
import type { TrelloBoard, TrelloCard, TrelloList } from "@/types";

const listStyles: Record<TrelloList, string> = {
    "To Do": "bg-status-imported-bg text-status-imported-text",
    Doing: "bg-status-review-bg text-status-review-text",
    Done: "bg-status-done-bg text-status-done-text",
};

type TrelloActivityProps = {
    board: TrelloBoard;
    cards: TrelloCard[]; // newest first
    meetings: Meeting[]; // to show "from {meeting title}"
};

export default function TrelloActivity({ board, cards, meetings }: TrelloActivityProps) {
    const meetingTitle = (id: string) => meetings.find((m) => m.id === id)?.title ?? "a meeting";

    return (
        <section aria-labelledby="trello-activity-title" className="card">
            <CardHeader
                id="trello-activity-title"
                title="Recently sent to Trello"
                meta={
                    board.connected && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-status-done-dot" />
                            Connected · {board.name} board
                        </p>
                    )
                }
                linkLabel={board.connected ? "Open board →" : undefined}
                linkHref={board.url}
                external
            />

            {!board.connected ? (
                <div className="flex flex-col items-center gap-3 border-t border-line px-6 py-8 text-center">
                    <p className="text-[15px] text-muted">Trello is not connected</p>
                    <Link href="/settings" className="btn-outline h-10 px-4 hover:text-aubergine">
                        Connect Trello
                    </Link>
                </div>
            ) : cards.length === 0 ? (
                <p className="border-t border-line px-6 py-8 text-center text-muted">No task sent to Trello yet.</p>
            ) : (
                <ul>
                    {cards.slice(0, 4).map((card) => (
                        <li key={card.id} className="flex items-center gap-4 border-t border-line px-6 py-4">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold text-ink">{card.title}</h3>
                                    <span className={`rounded-badge px-2 py-0.5 text-xs font-semibold ${listStyles[card.list]}`}>
                                        {card.list}
                                    </span>
                                </div>
                                <p className="text-[15px] text-muted">
                                    from {meetingTitle(card.meetingId)} · {timeAgo(card.createdAt)}
                                </p>
                            </div>

                            <a
                                href={card.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Open in Trello"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-muted hover:bg-subtle hover:text-sky-dark"
                            >
                                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                    <path d="M15 3h6v6M10 14 21 3" />
                                </svg>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
