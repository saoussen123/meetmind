"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
    {
        href: "/dashboard",
        label: "Home",
        icon: (
            <>
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5 9v11h14V9" />
            </>
        ),
    },
    {
        href: "/meetings",
        label: "Meetings",
        icon: (
            <>
                <rect x="3" y="6" width="13" height="12" rx="2" />
                <path d="m16 10 5-3v10l-5-3" />
            </>
        ),
    },
    {
        href: "/tasks",
        label: "Tasks",
        icon: (
            <>
                <path d="M9 6h12M9 12h12M9 18h12" />
                <path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2" />
            </>
        ),
    },
    {
        href: "/settings",
        label: "Settings",
        icon: (
            <>
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
            </>
        ),
    },
];

function NavLinks({ pathname }: { pathname: string | null }) {
    return (
        <ul className="flex flex-col">
            {items.map((item) => {
                const active = pathname?.startsWith(item.href) ?? false;

                return (
                    <li key={item.href}>
                        <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            className={`flex flex-col items-center gap-1.5 border-l-[3px] py-4 text-[13px] ${
                                active
                                    ? "border-brand-red bg-aubergine-light font-bold text-white hover:text-white"
                                    : "border-transparent font-semibold text-aubergine-text hover:bg-aubergine-light hover:text-white"
                            }`}
                        >
                            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                {item.icon}
                            </svg>
                            {item.label}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

function ActiveNavLinks() {
    return <NavLinks pathname={usePathname()} />;
}

export default function Sidebar() {
    return (
        <nav aria-label="Main navigation" className="w-24 shrink-0 bg-aubergine pt-2">
            {/* usePathname suspends on dynamic routes (meetings/[id]) with cacheComponents */}
            <Suspense fallback={<NavLinks pathname={null} />}>
                <ActiveNavLinks />
            </Suspense>
        </nav>
    );
}
