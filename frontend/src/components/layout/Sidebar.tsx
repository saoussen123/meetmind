"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import { getDashboardSummary } from "@/lib/api";
import { onMeetingsChanged } from "@/lib/meetings";

const iconProps = {
    "aria-hidden": true,
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
} as const;

const links = [
    {
        label: "Home",
        href: "/dashboard",
        icon: (
            <svg {...iconProps}>
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5 9v12h14V9" />
            </svg>
        ),
    },
    {
        label: "Meetings",
        href: "/meetings",
        icon: (
            <svg {...iconProps}>
                <rect x="2" y="6" width="14" height="12" rx="2" />
                <path d="m16 10 6-3v10l-6-3" />
            </svg>
        ),
    },
    {
        label: "Tasks",
        href: "/tasks",
        icon: (
            <svg {...iconProps}>
                <path d="m3 6 1.5 1.5L7 5" />
                <path d="m3 12 1.5 1.5L7 11" />
                <path d="m3 18 1.5 1.5L7 17" />
                <path d="M11 6h10M11 12h10M11 18h10" />
            </svg>
        ),
    },
    {
        label: "Settings",
        href: "/settings",
        icon: (
            <svg {...iconProps}>
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
        ),
    },
];

export default function Sidebar() {
    const pathname = usePathname();
    // The sidebar is not remounted on a workspace switch: the badge is re-read for the new one
    const { active } = useWorkspace();
    const [toReviewCount, setToReviewCount] = useState(0);
    // Bumped when a meeting is edited or deleted on the current page
    const [changes, setChanges] = useState(0);

    useEffect(() => onMeetingsChanged(() => setChanges((n) => n + 1)), []);

    // Meetings waiting for review (same count as the dashboard), re-read on each navigation so the badge follows
    // the changes made on other pages (and after an edit / delete). On error the badge is simply hidden
    // (AuthGuard and the pages already handle an expired session).
    useEffect(() => {
        let cancelled = false;
        getDashboardSummary()
            .then((summary) => {
                if (!cancelled) setToReviewCount(summary.toReviewCount);
            })
            .catch(() => {
                if (!cancelled) setToReviewCount(0);
            });
        return () => {
            cancelled = true;
        };
    }, [pathname, changes, active.id]);

    // Count badge on the Meetings item
    const badges: Record<string, number> = { "/meetings": toReviewCount };

    return (
        <nav aria-label="Main navigation" className="w-full border-b border-sidebar-border bg-sidebar md:w-24 md:border-r md:border-b-0 md:pt-3">
            {/* Horizontal bar on small screens, vertical column from md */}
            <ul className="flex md:flex-col">
                {links.map((link) => {
                    const active = pathname.startsWith(link.href);
                    const badge = badges[link.href] ?? 0;

                    return (
                        <li key={link.href} className="flex-1 md:flex-none">
                            <Link
                                href={link.href}
                                aria-current={active ? "page" : undefined}
                                className={`flex flex-col items-center gap-1.5 border-l-[3px] px-1 py-3.5 text-[13px] ${
                                    active
                                        ? "border-accent bg-sidebar-active font-bold text-sidebar-text-active hover:text-sidebar-text-active"
                                        : "border-transparent font-semibold text-sidebar-text hover:bg-sidebar-active/60 hover:text-sidebar-text-active"
                                }`}
                            >
                                {badge > 0 ? (
                                    <span className="relative flex">
                                        {link.icon}
                                        <span
                                            aria-hidden="true"
                                            className="absolute -top-2 -right-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white"
                                        >
                                            {badge}
                                        </span>
                                    </span>
                                ) : (
                                    link.icon
                                )}
                                {link.label}
                                {badge > 0 && <span className="sr-only">, {badge} to review</span>}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
