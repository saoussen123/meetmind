"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import StatusScreen from "@/components/ui/StatusScreen";

// Shown when a page crashes while rendering (data errors are handled inside each page)
export default function Error({ retry }: { error: unknown; retry: () => void }) {
    return (
        <StatusScreen title="Something went wrong" text="This page could not be displayed. Try again, or go back to your dashboard.">
            <button type="button" onClick={() => retry()} className="btn-primary">
                Try again
            </button>
            <Link href="/dashboard" className="btn-outline">
                Go to dashboard
            </Link>
        </StatusScreen>
    );
}
