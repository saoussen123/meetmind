"use client";

import Link from "next/link";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import CardHeader from "@/components/dashboard/CardHeader";
import { formatRelativeDateTime, plural } from "@/lib/dates";
import type { TrelloRecent } from "@/types";

// The last approved tasks that became Trello cards (GET /trello/recent); null when it could not load
export default function TrelloActivity({ recent }: { recent: TrelloRecent | null }) {
    // The Trello board is chosen by the project manager (Settings → Integrations)
    const { isManager } = useWorkspace();
    const meta = recent && recent.sentCount > 0 && (
        <p className="text-[13px] text-muted">{plural(recent.sentCount, "task")} synced to Trello</p>
    );

    return (
        <section aria-labelledby="trello-activity-title" className="card">
            <CardHeader
                id="trello-activity-title"
                title="Recently sent to Trello"
                meta={meta}
                linkLabel={recent?.connected && isManager ? "Settings" : undefined}
                linkHref="/settings?tab=integrations"
            />

            {recent === null ? (
                <p className="border-t border-line px-6 py-8 text-center text-[15px] text-muted">The Trello activity could not be loaded.</p>
            ) : recent.tasks.length === 0 ? (
                <div className="flex flex-col items-center gap-1 border-t border-line px-6 py-8 text-center">
                    <p className="text-[15px] text-muted">Nothing sent yet</p>
                    {recent.connected ? (
                        <p className="text-[13px] text-muted">Approved tasks appear here once they are sent to Trello.</p>
                    ) : isManager ? (
                        <p className="text-[13px] text-muted">
                            <Link href="/settings?tab=integrations" className="font-semibold">
                                Connect Trello in Settings
                            </Link>{" "}
                            to send your approved tasks.
                        </p>
                    ) : (
                        <p className="text-[13px] text-muted">Trello is not connected for this workspace.</p>
                    )}
                </div>
            ) : (
                <ul className="border-t border-line">
                    {recent.tasks.map((task) => (
                        <li key={task.id} className="flex items-center justify-between gap-3 border-b border-line px-6 py-3.5 last:border-b-0">
                            <div className="min-w-0">
                                <p className="truncate text-[15px] font-bold text-ink">{task.title}</p>
                                <p className="truncate text-[13px] text-muted">
                                    from{" "}
                                    <Link href={`/meetings/${task.meetingId}`} className="text-muted hover:text-ink">
                                        {task.meetingTitle}
                                    </Link>{" "}
                                    · {formatRelativeDateTime(task.sentToTrelloAt)}
                                </p>
                            </div>
                            {task.trelloCardUrl && (
                                <a
                                    href={task.trelloCardUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Open “${task.title}” in Trello (new tab)`}
                                    className="shrink-0 text-[13px] font-semibold"
                                >
                                    Open ↗
                                </a>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
