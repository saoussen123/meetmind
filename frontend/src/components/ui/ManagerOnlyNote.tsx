import { MANAGER_ONLY } from "@/lib/roles";

// Shown where an action is hidden for a member / viewer: says why it is not there
export default function ManagerOnlyNote({ children = MANAGER_ONLY, className = "" }: { children?: React.ReactNode; className?: string }) {
    return (
        <p className={`flex items-center gap-2 text-sm text-muted ${className}`}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            <span>{children}</span>
        </p>
    );
}
