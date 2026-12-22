"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import { getNotifications, markAllNotificationsRead } from "@/lib/api";
import { formatRelativeDateTime } from "@/lib/dates";
import type { AppNotification, NotificationFeed } from "@/types";

// New events show up without a reload
const REFRESH_MS = 60_000;

type FeedState = { status: "loading" } | { status: "error" } | { status: "ready"; feed: NotificationFeed };

// The bell of the top bar: the latest events of the active workspace (remounted when it changes)
export default function NotificationBell() {
    const { active } = useWorkspace();
    return <Bell key={active.id} />;
}

function Bell() {
    const [state, setState] = useState<FeedState>({ status: "loading" });
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const alive = useRef(false);

    const load = useCallback(() => {
        getNotifications()
            .then((feed) => {
                if (alive.current) setState({ status: "ready", feed });
            })
            .catch(() => {
                // A failed refresh keeps the list already shown
                if (alive.current) setState((current) => (current.status === "ready" ? current : { status: "error" }));
            });
    }, []);

    useEffect(() => {
        alive.current = true;
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => {
            alive.current = false;
            clearInterval(timer);
        };
    }, [load]);

    // Close on outside click or Escape
    useEffect(() => {
        if (!open) return;

        function onPointerDown(event: MouseEvent) {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        }
        function onKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") setOpen(false);
        }

        document.addEventListener("mousedown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [open]);

    function toggle() {
        if (!open) load();
        setOpen(!open);
    }

    async function markAllRead() {
        if (state.status !== "ready") return;
        // Shown as read at once; reloaded if the request fails
        setState({ status: "ready", feed: { unreadCount: 0, items: state.feed.items.map((item) => ({ ...item, read: true })) } });
        try {
            await markAllNotificationsRead();
        } catch {
            load();
        }
    }

    const unread = state.status === "ready" ? state.feed.unreadCount : 0;

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
                onClick={toggle}
                className="relative flex h-11 w-11 items-center justify-center rounded-btn text-ink hover:bg-subtle"
            >
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unread > 0 && (
                    <span aria-hidden="true" className="absolute top-1 right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] leading-none font-bold text-white">
                        {unread > 9 ? "9+" : unread}
                    </span>
                )}
            </button>

            {open && (
                <div role="dialog" aria-label="Notifications" className="card absolute top-full right-0 z-20 mt-2 w-[340px] max-w-[calc(100vw-2rem)] shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                        <p className="text-sm font-bold text-ink">Notifications</p>
                        <button
                            type="button"
                            onClick={markAllRead}
                            disabled={unread === 0}
                            className="text-[13px] font-semibold text-accent hover:text-accent-hover disabled:cursor-default disabled:text-muted"
                        >
                            Mark all as read
                        </button>
                    </div>

                    {state.status === "loading" && (
                        <p role="status" className="px-4 py-6 text-center text-sm text-muted">
                            Loading…
                        </p>
                    )}
                    {state.status === "error" && (
                        <p role="alert" className="px-4 py-6 text-center text-sm text-danger">
                            Notifications could not be loaded. Try again in a moment.
                        </p>
                    )}
                    {state.status === "ready" && state.feed.items.length === 0 && (
                        <p className="px-4 py-6 text-center text-sm text-muted">No notifications yet.</p>
                    )}
                    {state.status === "ready" && state.feed.items.length > 0 && (
                        <ul className="flex max-h-[360px] flex-col gap-0.5 overflow-y-auto p-1.5">
                            {state.feed.items.map((item) => (
                                <li key={item.id}>
                                    <NotificationItem item={item} onOpen={() => setOpen(false)} />
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

function NotificationItem({ item, onOpen }: { item: AppNotification; onOpen: () => void }) {
    const content = (
        <>
            <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read ? "bg-transparent" : "bg-accent"}`} />
            <span className="flex min-w-0 flex-col gap-0.5">
                <span className={`text-sm text-ink ${item.read ? "" : "font-semibold"}`}>
                    {item.title}
                    {!item.read && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="text-xs text-muted">{formatRelativeDateTime(item.createdAt)}</span>
            </span>
        </>
    );
    const className = "flex gap-2.5 rounded-btn px-3 py-2.5 text-left";

    if (!item.link) return <div className={className}>{content}</div>;
    return (
        <Link href={item.link} onClick={onOpen} className={`${className} hover:bg-subtle`}>
            {content}
        </Link>
    );
}
