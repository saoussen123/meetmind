import Link from "next/link";
import { cacheLife } from "next/cache";
import BackToTop from "@/components/landing/BackToTop";
import Logo from "@/components/ui/Logo";

// TODO: replace with the real contact address before going live
const CONTACT_EMAIL = "contact@meetmind.app";

type FooterLink = { label: string; href: string; kind: "anchor" | "route" | "mailto" };

const columns: { title: string; links: FooterLink[] }[] = [
    {
        title: "Product",
        links: [
            { label: "How it works", href: "#how-it-works", kind: "anchor" },
            { label: "Features", href: "#features", kind: "anchor" },
            { label: "Preview", href: "#preview", kind: "anchor" },
        ],
    },
    {
        title: "Account",
        links: [
            { label: "Sign in", href: "/login", kind: "route" },
            { label: "Get started", href: "/register", kind: "route" },
        ],
    },
    {
        title: "Contact",
        links: [{ label: "Contact us", href: `mailto:${CONTACT_EMAIL}`, kind: "mailto" }],
    },
];

const linkClassName = "text-[15px] text-muted no-underline hover:text-ink";

// The landing page is prerendered: Next 16 only allows reading the current date inside a cached scope
async function CopyrightYear() {
    "use cache";
    cacheLife("days");
    return <>{new Date().getFullYear()}</>;
}

export default function Footer() {
    return (
        <footer className="border-t border-line bg-surface">
            <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
                {/* ===== Top row: brand + link columns ===== */}
                <div className="grid grid-cols-1 gap-10 py-12 lg:grid-cols-4">
                    <div className="flex flex-col gap-4">
                        <Logo size="sm" href="/" />
                        <p className="text-[15px] leading-relaxed text-muted">
                            Record your meeting.
                            <br />
                            Get your Trello tasks.
                        </p>
                    </div>

                    <nav aria-label="Footer" className="grid grid-cols-1 gap-10 sm:grid-cols-3 lg:col-span-3">
                        {columns.map((column) => (
                            <div key={column.title} className="flex flex-col gap-4">
                                <h2 className="text-xs font-bold tracking-[0.12em] text-muted uppercase">{column.title}</h2>
                                <ul className="flex flex-col gap-3">
                                    {column.links.map((link) => (
                                        <li key={link.label}>
                                            {link.kind === "route" ? (
                                                <Link href={link.href} className={linkClassName}>
                                                    {link.label}
                                                </Link>
                                            ) : (
                                                <a href={link.href} className={linkClassName}>
                                                    {link.label}
                                                </a>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </nav>
                </div>

                {/* ===== Bottom row ===== */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-line py-6 text-sm text-muted sm:flex-row">
                    <p>
                        © <CopyrightYear /> MeetMind. All rights reserved.
                    </p>
                    <BackToTop />
                </div>
            </div>
        </footer>
    );
}
