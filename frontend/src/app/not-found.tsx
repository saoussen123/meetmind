import type { Metadata } from "next";
import Link from "next/link";
import StatusScreen from "@/components/ui/StatusScreen";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
    return (
        <StatusScreen eyebrow="404" title="Page not found" text="This page does not exist or was moved. Check the link, or go back to your dashboard.">
            <Link href="/dashboard" className="btn-primary">
                Go to dashboard
            </Link>
            <Link href="/" className="btn-outline">
                Back to home
            </Link>
        </StatusScreen>
    );
}
