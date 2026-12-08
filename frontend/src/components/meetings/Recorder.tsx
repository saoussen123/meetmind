"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import LiveTranscript, { type TranscriptLine } from "@/components/meetings/LiveTranscript";
import { clearSession } from "@/lib/auth";
import { formatDuration } from "@/lib/meetings";
import { RecordingFailure, RecordingSession, recordingErrorMessage } from "@/lib/recording";
import type { ApiMeeting, LiveTranscriptEvent } from "@/types";

type Phase = "idle" | "starting" | "recording" | "stopping";

type RecorderProps = {
    meeting: ApiMeeting;
    // The recording is over (stopped, or interrupted with an error message): the page reloads the meeting
    onEnded: (result: { error?: string }) => void;
};

const LEVEL_BARS = [0.15, 0.35, 0.55, 0.75, 0.9];

export default function Recorder({ meeting, onEnded }: RecorderProps) {
    const router = useRouter();
    const [phase, setPhase] = useState<Phase>("idle");
    const [error, setError] = useState("");
    const [elapsed, setElapsed] = useState(0);
    const [level, setLevel] = useState(0);
    const [lines, setLines] = useState<TranscriptLine[]>([]);
    const [partial, setPartial] = useState<{ speaker: string | null; text: string } | null>(null);
    const session = useRef<RecordingSession | null>(null);

    // Leaving the page stops everything (the backend then closes the recording)
    useEffect(() => () => session.current?.dispose(), []);

    // Timer, from the moment the backend confirmed the start
    useEffect(() => {
        if (phase !== "recording") return;
        const startedAt = Date.now();
        const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
        return () => clearInterval(timer);
    }, [phase]);

    function handleTranscript(event: LiveTranscriptEvent) {
        if (event.type === "partial") {
            setPartial({ speaker: event.speaker, text: event.text });
            return;
        }
        setPartial(null);
        setLines((current) => [
            ...current,
            { key: event.id ?? `${event.startTime}-${current.length}`, speaker: event.speaker, text: event.text, startTime: event.startTime },
        ]);
    }

    function handleFailure(failure: RecordingFailure) {
        session.current = null;
        if (failure.code === "unauthorized") {
            clearSession();
            router.replace("/login");
            return;
        }
        setPhase("idle");
        setLevel(0);
        onEnded({ error: failure.message });
    }

    async function start() {
        setError("");
        setLines([]);
        setPartial(null);
        setElapsed(0);
        setPhase("starting");
        try {
            const started = await RecordingSession.start(meeting.id, {
                onTranscript: handleTranscript,
                onFailure: handleFailure,
                onLevel: setLevel,
            });
            session.current = started.session;
            setPhase("recording");
        } catch (err) {
            const failure = err instanceof RecordingFailure ? err : new RecordingFailure("unknown", recordingErrorMessage("unknown"));
            if (failure.code === "unauthorized") {
                handleFailure(failure);
                return;
            }
            // Nothing was recorded: stay on the recorder with the reason
            setError(failure.message);
            setPhase("idle");
        }
    }

    async function stop() {
        const current = session.current;
        if (!current) return;
        setPhase("stopping");
        setLevel(0);
        try {
            await current.stop();
            session.current = null;
            onEnded({});
        } catch (err) {
            session.current = null;
            setPhase("idle");
            onEnded({ error: err instanceof RecordingFailure ? err.message : recordingErrorMessage("unknown") });
        }
    }

    const live = phase === "recording" || phase === "stopping";

    return (
        <section aria-labelledby="recorder-title" className="card flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span
                        aria-hidden="true"
                        className={`flex h-[52px] w-[52px] items-center justify-center rounded-card ${
                            live ? "bg-status-error-bg text-brand-red" : "bg-violet-soft text-ink"
                        }`}
                    >
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="9" y="3" width="6" height="11" rx="3" />
                            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                        </svg>
                    </span>
                    <div className="flex flex-col">
                        <h2 id="recorder-title" className="text-lg font-bold text-ink">
                            {live ? "Recording" : "Record your meeting"}
                        </h2>
                        <p className="text-sm text-muted">
                            {phase === "stopping"
                                ? "Saving the transcript…"
                                : live
                                  ? "Speak normally: the transcript appears below."
                                  : "Your browser will ask for access to the microphone."}
                        </p>
                    </div>
                </div>

                {live ? (
                    <div className="flex items-center gap-4">
                        {/* Level indicator */}
                        <div aria-hidden="true" className="flex h-6 items-end gap-1">
                            {LEVEL_BARS.map((threshold, index) => (
                                <span
                                    key={threshold}
                                    style={{ height: `${30 + index * 17}%` }}
                                    className={`w-1.5 rounded-full transition-colors ${level >= threshold ? "bg-brand-red" : "bg-line-strong"}`}
                                />
                            ))}
                        </div>
                        <span role="timer" aria-label="Recording time" className="font-mono text-lg text-ink">
                            {formatDuration(elapsed)}
                        </span>
                        <button type="button" onClick={stop} disabled={phase === "stopping"} className="btn-outline disabled:opacity-60">
                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-ink" />
                            {phase === "stopping" ? "Stopping…" : "Stop"}
                        </button>
                    </div>
                ) : (
                    <button type="button" onClick={start} disabled={phase === "starting"} className="btn-primary disabled:opacity-60">
                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-white" />
                        {phase === "starting" ? "Connecting…" : "Start recording"}
                    </button>
                )}
            </div>

            {error && (
                <p role="alert" className="rounded-btn bg-status-error-bg px-4 py-2.5 text-sm font-medium text-status-error-text">
                    {error}
                </p>
            )}

            {live && <LiveTranscript lines={lines} partial={partial} emptyText="Listening… the first words will appear here." />}
        </section>
    );
}
