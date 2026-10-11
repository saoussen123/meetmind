import Logo from "@/components/ui/Logo";

type AppHeaderProps = {
    userName?: string;
    userRole?: string;
    userInitials?: string;
};

export default function AppHeader({
    userName = "Saoussen Mraihi",
    userRole = "Project manager",
    userInitials = "SM",
}: AppHeaderProps) {
    return (
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 sm:px-7">
            <Logo size="sm" />

            <div className="flex items-center gap-3.5">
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

                <div className="flex items-center gap-2.5">
                    <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-sm font-bold text-white"
                    >
                        {userInitials}
                    </span>
                    <div className="hidden flex-col sm:flex">
                        <span className="text-sm leading-tight font-bold text-ink">{userName}</span>
                        <span className="text-xs text-muted">{userRole}</span>
                    </div>
                </div>
            </div>
        </header>
    );
}
