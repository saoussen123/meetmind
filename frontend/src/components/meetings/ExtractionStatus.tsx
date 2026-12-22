"use client";

import { useState } from "react";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import ManagerOnlyNote from "@/components/ui/ManagerOnlyNote";
import { ApiError, runExtraction } from "@/lib/api";
import type { ApiMeeting } from "@/types";

type ExtractionStatusProps = {
    // "processing", or "error" with an errorMessage (the extraction failed)
    meeting: ApiMeeting;
    // The extraction (re)started: the page shows "processing" and polls again
    onStarted: (meeting: ApiMeeting) => void;
    onUnauthorized: () => void;
};

// The AI extraction is running, or failed: "Run extraction" / "Retry extraction" start it again
export default function ExtractionStatus({ meeting, onStarted, onUnauthorized }: ExtractionStatusProps) {
    const [isStarting, setIsStarting] = useState(false);
    const [error, setError] = useState("");
    const failed = meeting.status === "error";
    // Only the project manager (re)starts the extraction
    const { isManager } = useWorkspace();

    async function start() {
        setError("");
        setIsStarting(true);
        try {
            const updated = await runExtraction(meeting.id);
            onStarted(updated);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
        } finally {
            setIsStarting(false);
        }
    }

    return (
        <section
            aria-labelledby="extraction-title"
            className={`card flex flex-col gap-4 p-6 sm:p-7 ${failed ? "border-danger/40" : ""}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    {!failed && (
                        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-accent" />
                    )}
                    <div className="flex flex-col">
                        <h2 id="extraction-title" className="text-lg font-bold text-ink">
                            {failed ? "The extraction failed" : "Extracting decisions and tasks…"}
                        </h2>
                        <p role={failed ? "alert" : "status"} className={`text-sm ${failed ? "text-danger" : "text-muted"}`}>
                            {failed
                                ? meeting.errorMessage
                                : "The AI is reading the transcript. This page updates by itself when it is done."}
                        </p>
                    </div>
                </div>

                {isManager && (
                    <button
                        type="button"
                        onClick={start}
                        disabled={isStarting}
                        className={`${failed ? "btn-primary" : "btn-outline"} disabled:opacity-60`}
                    >
                        {isStarting ? "Starting…" : failed ? "Retry extraction" : "Run extraction"}
                    </button>
                )}
            </div>

            {!isManager && failed && <ManagerOnlyNote>Only the project manager can retry the extraction.</ManagerOnlyNote>}

            {!failed && isManager && (
                <p className="text-[13px] text-muted">
                    Stuck here for a while (for example after a restart)? Use “Run extraction” to start it again.
                </p>
            )}

            {error && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {error}
                </p>
            )}
        </section>
    );
}
