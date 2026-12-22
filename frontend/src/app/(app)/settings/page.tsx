"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import EmailSettings from "@/components/settings/EmailSettings";
import TrelloSettings from "@/components/settings/TrelloSettings";
import { clearSession } from "@/lib/auth";

type Message = { text: string; error: boolean };

export default function SettingsPage() {
    const router = useRouter();
    const [message, setMessage] = useState<Message | null>(null);

    // Back from /settings/trello/callback: ?trello=connected → success message, then a clean URL
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        if (params.get("trello") !== "connected") return;
        router.replace("/settings", { scroll: false });
        // Deferred, and not cancelled on cleanup: in strict mode the second run may already see the clean URL
        setTimeout(() => setMessage({ text: "Trello connected. Now choose a board and a list.", error: false }), 0);
    }, [router]);

    // The message disappears by itself
    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(null), 5000);
        return () => clearTimeout(timer);
    }, [message]);

    // Expired session: same behaviour as AuthGuard
    const handleUnauthorized = useCallback(() => {
        clearSession();
        router.replace("/login");
    }, [router]);

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h1 className="page-title">Settings</h1>
                <p className="page-subtitle">Connect your tools and choose who MeetMind notifies.</p>
            </div>

            <p
                role="status"
                className={
                    message
                        ? `rounded-btn px-4 py-2.5 text-sm font-medium ${message.error ? "bg-danger-soft text-danger" : "bg-status-done-bg text-status-done-text"}`
                        : "sr-only"
                }
            >
                {message?.text}
            </p>

            <TrelloSettings onUnauthorized={handleUnauthorized} onMessage={setMessage} />

            <EmailSettings onUnauthorized={handleUnauthorized} onMessage={setMessage} />
        </div>
    );
}
