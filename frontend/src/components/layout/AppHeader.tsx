"use client";

import { useEffect, useRef, useState } from "react";
import Logo from "@/components/ui/Logo";
import { useCurrentUser } from "@/components/layout/AuthGuard";
import WorkspaceSwitcher from "@/components/layout/WorkspaceSwitcher";
import { logout } from "@/lib/auth";
import { initialsOf } from "@/lib/people";

type AppHeaderProps = {
    userName?: string;
    userSubtitle?: string; // under the name (default: the job title, else the email)
    userInitials?: string;
};

export default function AppHeader({ userName, userSubtitle, userInitials }: AppHeaderProps) {
    const user = useCurrentUser();
    // Under the name: the job title (the role is shown next to the workspace), else the email
    const subtitle = userSubtitle ?? (user.jobTitle || user.email);
    const name = userName ?? ([user.firstName, user.lastName].filter(Boolean).join(" ") || user.email);
    const initials = userInitials ?? initialsOf(name);

    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Close the user menu on outside click or Escape
    useEffect(() => {
        if (!menuOpen) return;

        function onPointerDown(event: MouseEvent) {
            if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
        }
        function onKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") setMenuOpen(false);
        }

        document.addEventListener("mousedown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [menuOpen]);

    return (
        <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-7">
            {/* Breadcrumb: MeetMind / workspace */}
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <Logo size="sm" href="/" textClassName="hidden md:inline" />
                <WorkspaceSwitcher />
            </div>

            <div className="flex shrink-0 items-center gap-3.5">
                <button
                    type="button"
                    aria-label="Notifications"
                    className="flex h-11 w-11 items-center justify-center rounded-btn text-ink hover:bg-subtle"
                >
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                    </svg>
                </button>

                <div ref={menuRef} className="relative">
                    <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        aria-label={`Account menu for ${name}`}
                        onClick={() => setMenuOpen((open) => !open)}
                        className="flex items-center gap-2.5 rounded-btn text-left"
                    >
                        <span
                            aria-hidden="true"
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-sm font-bold text-white"
                        >
                            {initials}
                        </span>
                        <span className="hidden flex-col sm:flex">
                            <span className="text-sm leading-tight font-bold text-ink">{name}</span>
                            <span className="max-w-[200px] truncate text-xs text-muted">{subtitle}</span>
                        </span>
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="hidden text-muted sm:block">
                            <path d="m6 9 6 6 6-6" />
                        </svg>
                    </button>

                    {menuOpen && (
                        <div
                            role="menu"
                            aria-label="Account"
                            className="card absolute top-full right-0 z-20 mt-2 w-60 p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                        >
                            <div className="border-b border-line px-3 pt-2 pb-3">
                                <p className="truncate text-sm font-bold text-ink">{name}</p>
                                <p className="truncate text-[13px] text-muted">{user.email}</p>
                            </div>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={logout}
                                className="mt-1.5 flex w-full items-center gap-2.5 rounded-btn px-3 py-2.5 text-left text-sm font-semibold text-ink hover:bg-subtle"
                            >
                                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                    <path d="m16 17 5-5-5-5" />
                                    <path d="M21 12H9" />
                                </svg>
                                Log out
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
