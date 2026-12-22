"use client";

import { useEffect, useId, useState } from "react";
import { ApiError, getTrelloBoards, getTrelloLists } from "@/lib/api";
import type { TrelloBoard, TrelloList, TrelloTarget } from "@/types";

type Options<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; items: T[] };

type BoardListPickerProps = {
    // The board and list selected at first (e.g. the saved default)
    initialBoardId?: string | null;
    initialListId?: string | null;
    // Called when the user changes the choice: the full target, or null while the list is missing
    onChange: (target: TrelloTarget | null) => void;
    onUnauthorized: () => void;
};

function messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

// Board select, then the lists of that board (GET /trello/boards, /trello/boards/:id/lists)
export default function BoardListPicker({ initialBoardId, initialListId, onChange, onUnauthorized }: BoardListPickerProps) {
    const id = useId();
    const [boards, setBoards] = useState<Options<TrelloBoard>>({ status: "loading" });
    // Loading at once when a board is already chosen
    const [lists, setLists] = useState<Options<TrelloList> | null>(initialBoardId ? { status: "loading" } : null);
    const [boardId, setBoardId] = useState(initialBoardId ?? "");
    const [listId, setListId] = useState(initialListId ?? "");

    useEffect(() => {
        let cancelled = false;
        getTrelloBoards()
            .then((items) => {
                if (!cancelled) setBoards({ status: "ready", items });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    onUnauthorized();
                    return;
                }
                setBoards({ status: "error", message: messageOf(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [onUnauthorized]);

    useEffect(() => {
        if (!boardId) return;
        let cancelled = false;
        getTrelloLists(boardId)
            .then((items) => {
                if (!cancelled) setLists({ status: "ready", items });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    onUnauthorized();
                    return;
                }
                setLists({ status: "error", message: messageOf(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [boardId, onUnauthorized]);

    // The choice is reported when the user changes it (the initial one is the parent's own)
    function chooseBoard(next: string) {
        setBoardId(next);
        setListId("");
        setLists(next ? { status: "loading" } : null);
        onChange(null);
    }

    function chooseList(next: string) {
        setListId(next);
        const board = boards.status === "ready" ? boards.items.find((b) => b.id === boardId) : undefined;
        const list = lists?.status === "ready" ? lists.items.find((l) => l.id === next) : undefined;
        onChange(board && list ? { boardId: board.id, boardName: board.name, listId: list.id, listName: list.name } : null);
    }

    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-board`} className="label">
                    Board
                </label>
                <select
                    id={`${id}-board`}
                    value={boardId}
                    onChange={(e) => chooseBoard(e.target.value)}
                    disabled={boards.status !== "ready"}
                    className="input disabled:opacity-60"
                >
                    <option value="">{boards.status === "loading" ? "Loading boards…" : "Choose a board"}</option>
                    {boards.status === "ready" &&
                        boards.items.map((b) => (
                            <option key={b.id} value={b.id}>
                                {b.name}
                            </option>
                        ))}
                </select>
                {boards.status === "error" && <p className="text-sm text-danger">{boards.message}</p>}
                {boards.status === "ready" && boards.items.length === 0 && <p className="text-sm text-muted">No open board on this Trello account.</p>}
            </div>

            <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-list`} className="label">
                    List
                </label>
                <select
                    id={`${id}-list`}
                    value={listId}
                    onChange={(e) => chooseList(e.target.value)}
                    disabled={lists?.status !== "ready"}
                    className="input disabled:opacity-60"
                >
                    <option value="">{lists?.status === "loading" ? "Loading lists…" : boardId ? "Choose a list" : "Choose a board first"}</option>
                    {lists?.status === "ready" &&
                        lists.items.map((l) => (
                            <option key={l.id} value={l.id}>
                                {l.name}
                            </option>
                        ))}
                </select>
                {lists?.status === "error" && <p className="text-sm text-danger">{lists.message}</p>}
                {lists?.status === "ready" && lists.items.length === 0 && <p className="text-sm text-muted">This board has no open list.</p>}
            </div>
        </div>
    );
}
