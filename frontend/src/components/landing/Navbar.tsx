"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { getToken } from "@/lib/auth";

const sections = [
    { href: "#how-it-works", label: "How it works" },
    { href: "#features", label: "Features" },
    { href: "#preview", label: "Preview" },
];

// Logged-in state is read on the client only (false during server rendering → no hydration mismatch)
function subscribe(onChange: () => void) {
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
}
const hasToken = () => getToken() !== null;
const hasTokenOnServer = () => false;

export default function Navbar() {
    const loggedIn = useSyncExternalStore(subscribe, hasToken, hasTokenOnServer);

    return (
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
            <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
                <Logo size="sm" href="/" />

                <nav aria-label="Page sections" className="hidden md:block">
                    <ul className="flex items-center gap-8">
                        {sections.map((section) => (
                            <li key={section.href}>
                                <a href={section.href} className="text-[15px] font-semibold text-muted hover:text-ink">
                                    {section.label}
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>

                {loggedIn ? (
                    <Link href="/dashboard" className="btn-primary h-11 text-white hover:text-white">
                        Go to dashboard
                    </Link>
                ) : (
                    <div className="flex items-center gap-2 sm:gap-5">
                        <Link href="/login" className="px-2 text-[15px] font-bold text-ink hover:text-ink">
                            Sign in
                        </Link>
                        <Link href="/register" className="btn-primary h-11 px-4 text-white hover:text-white sm:px-5">
                            Get started
                        </Link>
                    </div>
                )}
            </div>
        </header>
    );
}
