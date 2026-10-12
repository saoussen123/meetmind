"use client";

import Link from "next/link";

type LogoLinkProps = {
    href: string;
    children: React.ReactNode;
};

// Link used by <Logo href>: on the page it points to, Next keeps the scroll position,
// so scroll back to the top instead (e.g. clicking the logo while already on "/")
export default function LogoLink({ href, children }: LogoLinkProps) {
    return (
        <Link
            href={href}
            aria-label="MeetMind home"
            onClick={(event) => {
                if (window.location.pathname === href) {
                    event.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            }}
            className="inline-flex w-fit rounded-lg transition-opacity hover:opacity-80"
        >
            {children}
        </Link>
    );
}
