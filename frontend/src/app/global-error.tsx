"use client"; // Error boundaries must be Client Components

import "./globals.css";
import StatusScreen from "@/components/ui/StatusScreen";

// Replaces the root layout when it crashes itself, so it renders its own <html> and <body>
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
    return (
        <html lang="en">
            <body className="font-sans antialiased">
                <title>Something went wrong · MeetMind</title>
                <StatusScreen title="Something went wrong" text="MeetMind could not be displayed. Try again, or reload the page.">
                    <button type="button" onClick={() => retry()} className="btn-primary">
                        Try again
                    </button>
                    {/* A plain link: the app router may be the part that failed */}
                    <a href="/dashboard" className="btn-outline">
                        Go to dashboard
                    </a>
                </StatusScreen>
            </body>
        </html>
    );
}
