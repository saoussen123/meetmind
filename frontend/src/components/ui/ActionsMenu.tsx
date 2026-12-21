"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

// A link, or a button that runs an action; danger: shown in red (Delete)
export type ActionsMenuItem = { label: string; href: string } | { label: string; onSelect: () => void; danger?: boolean };

type ActionsMenuProps = {
    title: string; // for the button's accessible name: "Actions for <title>"
    items: ActionsMenuItem[];
};

const itemBase = "flex w-full items-center gap-2.5 rounded-btn px-3 py-2 text-left text-sm font-semibold no-underline hover:bg-subtle focus:bg-subtle focus:outline-none";
const itemClassName = `${itemBase} text-ink hover:text-ink`;
const dangerItemClassName = `${itemBase} text-status-error-text hover:text-status-error-text`;

// "⋯" button with a menu of links and actions. The menu is position: fixed so a table's
// horizontal scroll container does not cut it off.
export default function ActionsMenu({ title, items }: ActionsMenuProps) {
    const [position, setPosition] = useState<{ top: number; right: number } | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const open = position !== null;

    function openMenu() {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (rect) setPosition({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
    }

    function close(returnFocus = false) {
        setPosition(null);
        if (returnFocus) buttonRef.current?.focus();
    }

    // Focus the first item; close on outside click, scroll and resize (the position would be stale)
    useEffect(() => {
        if (!open) return;
        menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();

        function onPointerDown(event: MouseEvent) {
            const target = event.target as Node;
            if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) close();
        }
        function onViewportChange() {
            close();
        }
        document.addEventListener("mousedown", onPointerDown);
        window.addEventListener("scroll", onViewportChange, true);
        window.addEventListener("resize", onViewportChange);
        return () => {
            document.removeEventListener("mousedown", onPointerDown);
            window.removeEventListener("scroll", onViewportChange, true);
            window.removeEventListener("resize", onViewportChange);
        };
    }, [open]);

    // Arrow keys / Home / End move between the items, Escape closes, Tab leaves the menu
    function handleMenuKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        const index = items.indexOf(document.activeElement as HTMLElement);
        let next: number | null = null;
        if (e.key === "ArrowDown") next = (index + 1) % items.length;
        else if (e.key === "ArrowUp") next = (index - 1 + items.length) % items.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = items.length - 1;
        else if (e.key === "Escape") {
            e.preventDefault();
            close(true);
            return;
        } else if (e.key === "Tab") {
            close();
            return;
        }
        if (next !== null) {
            e.preventDefault();
            items[next]?.focus();
        }
    }

    function choose(action: () => void) {
        close(true);
        action();
    }

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                aria-label={`Actions for ${title}`}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => (open ? close() : openMenu())}
                onKeyDown={(e) => {
                    if (e.key === "ArrowDown" && !open) {
                        e.preventDefault();
                        openMenu();
                    }
                }}
                className="flex h-9 w-9 items-center justify-center rounded-btn text-ink hover:bg-subtle"
            >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="5" cy="12" r="1.8" />
                    <circle cx="12" cy="12" r="1.8" />
                    <circle cx="19" cy="12" r="1.8" />
                </svg>
            </button>

            {position && (
                <div
                    ref={menuRef}
                    role="menu"
                    aria-label={`Actions for ${title}`}
                    onKeyDown={handleMenuKeyDown}
                    style={{ top: position.top, right: position.right }}
                    className="card fixed z-30 w-48 p-1.5 text-left shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                >
                    {items.map((item) =>
                        "href" in item ? (
                            <Link key={item.label} href={item.href} role="menuitem" className={itemClassName}>
                                {item.label}
                            </Link>
                        ) : (
                            <button
                                key={item.label}
                                type="button"
                                role="menuitem"
                                onClick={() => choose(item.onSelect)}
                                className={item.danger ? dangerItemClassName : itemClassName}
                            >
                                {item.label}
                            </button>
                        ),
                    )}
                </div>
            )}
        </>
    );
}
