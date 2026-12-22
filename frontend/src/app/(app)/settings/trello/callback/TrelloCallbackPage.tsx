"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, connectTrello } from "@/lib/api";
import { clearSession } from "@/lib/auth";

// Trello's authorize page comes back here with #token=… (callback_method=fragment)
export default function TrelloCallbackPage() {
    const router = useRouter();
    const [error, setError] = useState("");
    // Strict mode runs effects twice in development: the token is sent once
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return;
        started.current = true;

        const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
        // The token never stays in the address bar or the history
        window.history.replaceState(null, "", window.location.pathname);

        if (!token) {
            // Deferred, and not cancelled on cleanup: the guarded second run would never set it again
            setTimeout(() => setError("Trello did not send an access token. Connect Trello again."), 0);
            return;
        }

        connectTrello(token)
            .then(() => router.replace("/settings?tab=integrations&trello=connected"))
            .catch((err: unknown) => {
                if (err instanceof ApiError && err.status === 401) {
                    clearSession();
                    router.replace("/login");
                    return;
                }
                setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            });
    }, [router]);

    if (error) {
        return (
            <div role="alert" className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
                <p className="text-[17px] font-bold text-ink">Trello could not be connected</p>
                <p className="max-w-[420px] text-[15px] text-danger">{error}</p>
                <Link href="/settings?tab=integrations" className="btn-outline mt-2">
                    Back to Settings
                </Link>
            </div>
        );
    }

    return (
        <div className="card px-5 py-10 text-center">
            <p role="status" className="text-[15px] text-muted">
                Connecting your Trello account…
            </p>
        </div>
    );
}
