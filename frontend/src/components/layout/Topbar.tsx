import Link from "next/link";
import Logo from "@/components/ui/Logo";

// TODO: replace with the logged-in user once auth is wired (lib/auth.ts)
const user = { name: "Saoussen Mraihi", role: "Project manager" };

function initials(name: string) {
    return name
        .split(" ")
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
}

export default function Topbar() {
    return (
        <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-line bg-surface px-5 sm:px-7">
            <Link href="/dashboard" aria-label="MeetMind home">
                <Logo size="sm" />
            </Link>

            <div className="flex items-center gap-5">
                <button type="button" aria-label="Notifications" className="text-ink hover:text-violet">
                    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                        <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
                    </svg>
                </button>

                <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet text-sm font-bold text-white">
                        {initials(user.name)}
                    </span>
                    <div className="hidden flex-col sm:flex">
                        <span className="text-sm font-bold text-ink">{user.name}</span>
                        <span className="text-xs text-muted">{user.role}</span>
                    </div>
                </div>
            </div>
        </header>
    );
}
