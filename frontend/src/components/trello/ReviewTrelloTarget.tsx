"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import BoardListPicker from "@/components/trello/BoardListPicker";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { ApiError, getTrelloStatus } from "@/lib/api";
import type { TrelloReviewChoice, TrelloStatus, TrelloTarget } from "@/types";

const BOARD_NAME_MAX_LENGTH = 100;

type Mode = "existing" | "new";

const MODES = [
    { value: "existing", label: "Existing board" },
    { value: "new", label: "New board" },
] as const;

// valid: false while the expanded choice is incomplete (no list, or no board name)
export type TrelloChoiceState = { choice: TrelloReviewChoice; valid: boolean };

type ReviewTrelloTargetProps = {
    defaultBoardName: string; // pre-filled name of a new board: "<meeting title> – Dec 21"
    onChange: (state: TrelloChoiceState) => void;
    onUnauthorized: () => void;
};

// Above the submit button: where the approved tasks of THIS meeting go ("Change" → another list or a new board)
export default function ReviewTrelloTarget({ defaultBoardName, onChange, onUnauthorized }: ReviewTrelloTargetProps) {
    const id = useId();
    const [status, setStatus] = useState<TrelloStatus | null>(null);
    const [failed, setFailed] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [mode, setMode] = useState<Mode>("existing");
    const [picked, setPicked] = useState<TrelloTarget | null>(null);
    const [boardName, setBoardName] = useState(defaultBoardName);

    useEffect(() => {
        let cancelled = false;
        getTrelloStatus()
            .then((trello) => {
                if (!cancelled) setStatus(trello);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    onUnauthorized();
                    return;
                }
                setFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, [onUnauthorized]);

    // The choice the review sends: nothing (default board), a list, or a new board
    function report(next: { expanded: boolean; mode: Mode; picked: TrelloTarget | null; boardName: string }) {
        if (!next.expanded) {
            onChange({ choice: {}, valid: true });
            return;
        }
        if (next.mode === "existing") {
            onChange({ choice: next.picked ? { trelloTarget: next.picked } : {}, valid: next.picked !== null });
            return;
        }
        const name = next.boardName.trim();
        const valid = name.length > 0 && name.length <= BOARD_NAME_MAX_LENGTH;
        onChange({ choice: valid ? { newBoardName: name } : {}, valid });
    }

    const current = { expanded, mode, picked, boardName };
    function update(changes: Partial<typeof current>) {
        const next = { ...current, ...changes };
        if (changes.expanded !== undefined) setExpanded(next.expanded);
        if (changes.mode !== undefined) setMode(next.mode);
        if (changes.picked !== undefined) setPicked(next.picked);
        if (changes.boardName !== undefined) setBoardName(next.boardName);
        report(next);
    }

    const box = "flex flex-col gap-3 rounded-card border border-line bg-subtle px-4 py-3.5 text-[15px]";

    if (failed) {
        return <p className={`${box} text-muted`}>Trello could not be checked: the tasks are still saved in MeetMind.</p>;
    }
    if (!status) {
        return (
            <p role="status" className={`${box} text-muted`}>
                Checking Trello…
            </p>
        );
    }
    if (!status.configured) return null;
    if (!status.connected) {
        return (
            <p className={`${box} text-muted`}>
                <span>
                    Trello not connected —{" "}
                    <Link href="/settings?tab=integrations" className="font-semibold">
                        Connect in Settings
                    </Link>
                </span>
            </p>
        );
    }

    const destination = status.listId ? `${status.boardName} › ${status.listName}` : null;
    const name = boardName.trim();

    return (
        <section aria-label="Trello" className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted">
                    Send to Trello:{" "}
                    {expanded ? (
                        <span className="font-semibold text-ink">
                            {mode === "new" ? (name ? `${name} › To Do` : "a new board") : picked ? `${picked.boardName} › ${picked.listName}` : "choose a list"}
                        </span>
                    ) : destination ? (
                        <span className="font-semibold text-ink">{destination}</span>
                    ) : (
                        <span>no default board — the tasks stay in MeetMind</span>
                    )}
                </p>
                <button
                    type="button"
                    onClick={() => update({ expanded: !expanded })}
                    aria-expanded={expanded}
                    aria-controls={`${id}-choice`}
                    className="text-sm font-semibold text-accent hover:text-accent-hover hover:underline"
                >
                    {expanded ? (destination ? "Use the default" : "Cancel") : "Change"}
                </button>
            </div>

            {expanded && (
                <div id={`${id}-choice`} className="flex flex-col gap-4 border-t border-line pt-3.5">
                    <SegmentedControl label="Trello board for this meeting" options={MODES} value={mode} onChange={(next) => update({ mode: next })} />

                    {mode === "existing" ? (
                        <BoardListPicker onChange={(target) => update({ picked: target })} onUnauthorized={onUnauthorized} />
                    ) : (
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor={`${id}-board-name`} className="label">
                                Board name
                            </label>
                            <input
                                id={`${id}-board-name`}
                                value={boardName}
                                onChange={(e) => update({ boardName: e.target.value })}
                                maxLength={BOARD_NAME_MAX_LENGTH + 20}
                                aria-invalid={!name || name.length > BOARD_NAME_MAX_LENGTH || undefined}
                                className="input"
                            />
                            <p className={`text-sm ${!name || name.length > BOARD_NAME_MAX_LENGTH ? "text-danger" : "text-muted"}`}>
                                {!name
                                    ? "The board needs a name."
                                    : name.length > BOARD_NAME_MAX_LENGTH
                                      ? `The board name must be at most ${BOARD_NAME_MAX_LENGTH} characters.`
                                      : "Creates 5 lists: Backlog · To Do · In Progress · In Review · Done. The tasks go to “To Do”."}
                            </p>
                        </div>
                    )}

                    <p className="text-sm text-muted">
                        Only for this meeting.{" "}
                        {status.boardName ? `Your default board stays “${status.boardName}”.` : "Your default board is not changed."}
                    </p>
                </div>
            )}
        </section>
    );
}
