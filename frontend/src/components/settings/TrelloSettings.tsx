"use client";

import { useEffect, useId, useState } from "react";
import BoardListPicker from "@/components/trello/BoardListPicker";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { ApiError, createTrelloBoard, disconnectTrello, getTrelloAuthUrl, getTrelloStatus, setTrelloTarget } from "@/lib/api";
import type { CreatedBoard, TrelloStatus, TrelloTarget } from "@/types";

type TrelloSettingsProps = {
    onUnauthorized: () => void;
    onMessage: (message: { text: string; error: boolean }) => void;
};

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; trello: TrelloStatus };

// The lists of a board created by MeetMind (backend TRELLO_DEFAULT_LISTS)
export const NEW_BOARD_LISTS = ["Backlog", "To Do", "In Progress", "In Review", "Done"] as const;
export const BOARD_NAME_MAX_LENGTH = 100;

function messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

const NOT_CONNECTED: Partial<TrelloStatus> = {
    connected: false,
    username: null,
    boardId: null,
    boardName: null,
    boardUrl: null,
    listId: null,
    listName: null,
};

const trelloIcon = (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <rect x="7" y="7" width="3.5" height="9" rx="1" />
        <rect x="13.5" y="7" width="3.5" height="5.5" rx="1" />
    </svg>
);

// /settings → "Trello": connect the user's own account, then choose (or create) where approved tasks become cards
export default function TrelloSettings({ onUnauthorized, onMessage }: TrelloSettingsProps) {
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const [isConnecting, setIsConnecting] = useState(false);
    const [isDisconnecting, setIsDisconnecting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getTrelloStatus()
            .then((trello) => {
                if (!cancelled) setState({ status: "ready", trello });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    onUnauthorized();
                    return;
                }
                setState({ status: "error", message: messageOf(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [attempt, onUnauthorized]);

    // Leaves MeetMind for Trello's authorize page
    async function connect() {
        setIsConnecting(true);
        try {
            const { url } = await getTrelloAuthUrl();
            window.location.assign(url);
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                onUnauthorized();
                return;
            }
            onMessage({ text: messageOf(error), error: true });
            setIsConnecting(false);
        }
    }

    async function disconnect() {
        setIsDisconnecting(true);
        try {
            await disconnectTrello();
            setState((current) => (current.status === "ready" ? { status: "ready", trello: { ...current.trello, ...NOT_CONNECTED } } : current));
            onMessage({ text: "Trello disconnected. Approved tasks now stay in MeetMind only.", error: false });
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                onUnauthorized();
                return;
            }
            onMessage({ text: messageOf(error), error: true });
        } finally {
            setIsDisconnecting(false);
        }
    }

    const connected = state.status === "ready" && state.trello.connected ? state.trello : null;

    return (
        <section aria-labelledby="trello-title" className="card flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-accent-soft text-accent">
                        {trelloIcon}
                    </span>
                    <div className="flex flex-col gap-0.5">
                        <h2 id="trello-title" className="text-lg font-bold text-ink">
                            Trello
                        </h2>
                        {connected ? (
                            <p className="text-[15px] text-muted">
                                Connected as <span className="font-bold text-ink">@{connected.username}</span>
                            </p>
                        ) : (
                            <p className="text-[15px] text-muted">Every task you approve on a review becomes a card in the Trello list you choose.</p>
                        )}
                    </div>
                </div>
                {connected && (
                    <button type="button" onClick={disconnect} disabled={isDisconnecting} className="btn-danger-outline h-10 px-4 disabled:opacity-60">
                        {isDisconnecting ? "Disconnecting…" : "Disconnect"}
                    </button>
                )}
            </div>

            {state.status === "loading" && (
                <p role="status" className="text-[15px] text-muted">
                    Loading your Trello connection…
                </p>
            )}

            {state.status === "error" && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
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

            {state.status === "ready" && !state.trello.connected && (
                <div className="flex flex-col items-start gap-3 border-t border-line pt-5">
                    {state.trello.configured ? (
                        <p className="text-[15px] text-muted">Not connected: approved tasks stay in MeetMind only.</p>
                    ) : (
                        <p className="text-[15px] text-muted">Trello is not set up on this server yet (TRELLO_API_KEY is missing in backend/.env).</p>
                    )}
                    <button type="button" onClick={connect} disabled={isConnecting || !state.trello.configured} className="btn-primary disabled:opacity-60">
                        {isConnecting ? "Opening Trello…" : "Connect Trello"}
                    </button>
                </div>
            )}

            {connected && (
                <DefaultTarget
                    trello={connected}
                    onChanged={(trello) => setState({ status: "ready", trello })}
                    onMessage={onMessage}
                    onUnauthorized={onUnauthorized}
                />
            )}
        </section>
    );
}

type Mode = "existing" | "new";

const MODES = [
    { value: "existing", label: "Use an existing board" },
    { value: "new", label: "Create a new board" },
] as const;

type DefaultTargetProps = {
    trello: TrelloStatus;
    onChanged: (trello: TrelloStatus) => void;
    onMessage: (message: { text: string; error: boolean }) => void;
    onUnauthorized: () => void;
};

// "Default: Board › List", then an existing board (Board → List → Save) or a new one (name → Create board)
function DefaultTarget({ trello, onChanged, onMessage, onUnauthorized }: DefaultTargetProps) {
    const [mode, setMode] = useState<Mode>("existing");

    return (
        <div className="flex flex-col gap-5 border-t border-line pt-5">
            <p className="text-[15px] text-muted">
                {trello.listId ? (
                    <>
                        Default:{" "}
                        <span className="font-semibold text-ink">
                            {trello.boardName} › {trello.listName}
                        </span>
                        {trello.boardUrl && (
                            <>
                                {" · "}
                                <a href={trello.boardUrl} target="_blank" rel="noopener noreferrer" className="font-semibold">
                                    Open in Trello ↗
                                </a>
                            </>
                        )}
                    </>
                ) : (
                    "No default board yet: until you choose one, approved tasks stay in MeetMind only."
                )}
            </p>

            <SegmentedControl label="Default Trello board" options={MODES} value={mode} onChange={setMode} />

            {mode === "existing" ? (
                <ExistingBoard
                    trello={trello}
                    onSaved={(next) => {
                        onChanged(next);
                        onMessage({ text: `Approved tasks will be sent to ${next.boardName} › ${next.listName}.`, error: false });
                    }}
                    onUnauthorized={onUnauthorized}
                />
            ) : (
                <NewBoard
                    onCreated={(board) => onChanged({ ...trello, ...board })}
                    onUnauthorized={onUnauthorized}
                />
            )}
        </div>
    );
}

function ExistingBoard({ trello, onSaved, onUnauthorized }: { trello: TrelloStatus; onSaved: (trello: TrelloStatus) => void; onUnauthorized: () => void }) {
    const [picked, setPicked] = useState<TrelloTarget | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState("");

    const unchanged = picked !== null && picked.boardId === trello.boardId && picked.listId === trello.listId;
    const canSave = picked !== null && !unchanged && !isSaving;

    async function save() {
        if (!picked) return;
        setSaveError("");
        setIsSaving(true);
        try {
            onSaved(await setTrelloTarget(picked));
            setPicked(null);
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                onUnauthorized();
                return;
            }
            setSaveError(messageOf(error));
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <BoardListPicker
                initialBoardId={trello.boardId}
                initialListId={trello.listId}
                onChange={(target) => {
                    setPicked(target);
                    setSaveError("");
                }}
                onUnauthorized={onUnauthorized}
            />
            {saveError && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {saveError}
                </p>
            )}
            <div className="flex justify-end">
                <button type="button" onClick={save} disabled={!canSave} className="btn-primary disabled:opacity-60">
                    {isSaving ? "Saving…" : "Save"}
                </button>
            </div>
        </div>
    );
}

function NewBoard({ onCreated, onUnauthorized }: { onCreated: (board: CreatedBoard) => void; onUnauthorized: () => void }) {
    const id = useId();
    const [name, setName] = useState("");
    const [isCreating, setIsCreating] = useState(false);
    const [error, setError] = useState("");
    const [created, setCreated] = useState<CreatedBoard | null>(null);

    const trimmed = name.trim();
    const tooLong = trimmed.length > BOARD_NAME_MAX_LENGTH;
    const canCreate = trimmed.length > 0 && !tooLong && !isCreating;

    async function create(event: React.FormEvent) {
        event.preventDefault();
        if (!canCreate) return;
        setError("");
        setCreated(null);
        setIsCreating(true);
        try {
            const board = await createTrelloBoard(trimmed);
            setCreated(board);
            setName("");
            onCreated(board);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(messageOf(err));
        } finally {
            setIsCreating(false);
        }
    }

    return (
        <form onSubmit={create} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-name`} className="label">
                    Board name
                </label>
                <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                        id={`${id}-name`}
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            setError("");
                        }}
                        placeholder="e.g. MeetMind – Sprint 1"
                        maxLength={BOARD_NAME_MAX_LENGTH + 20}
                        aria-describedby={`${id}-help`}
                        aria-invalid={tooLong || undefined}
                        className="input sm:flex-1"
                    />
                    <button type="submit" disabled={!canCreate} className="btn-primary shrink-0 disabled:opacity-60">
                        {isCreating ? "Creating…" : "Create board"}
                    </button>
                </div>
                <p id={`${id}-help`} className={`text-sm ${tooLong ? "text-danger" : "text-muted"}`}>
                    {tooLong
                        ? `The board name must be at most ${BOARD_NAME_MAX_LENGTH} characters.`
                        : `Creates 5 lists: ${NEW_BOARD_LISTS.join(" · ")}. Approved tasks go to “To Do”.`}
                </p>
            </div>

            {error && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {error}
                </p>
            )}

            {created && (
                <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-btn bg-status-done-bg px-4 py-2.5 text-sm font-medium text-status-done-text">
                    <span>Board “{created.boardName}” created and set as default</span>
                    {created.boardUrl && (
                        <a href={created.boardUrl} target="_blank" rel="noopener noreferrer" className="font-bold">
                            Open in Trello ↗
                        </a>
                    )}
                </p>
            )}
        </form>
    );
}
