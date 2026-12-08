"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, createMeeting } from "@/lib/api";
import { clearSession } from "@/lib/auth";

// Creates the meeting as a draft (POST /meetings) and opens it.
// Only the title is saved for now: date, language and participants are not stored by the backend yet,
// and the live recording comes in a later branch.

const LANGUAGES = [
    { value: "fr", label: "French" },
    { value: "en", label: "English" },
    { value: "ar", label: "Arabic" },
];

const STEPS = [
    { title: "Recording", description: "Waiting for your recording" },
    { title: "Transcription", description: "Speech becomes text" },
    { title: "Extraction", description: "Summary, decisions, tasks" },
    { title: "Your validation", description: "You approve before sending" },
];

export default function NewMeetingPage() {
    const router = useRouter();
    const [title, setTitle] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [date, setDate] = useState("");
    const [language, setLanguage] = useState("fr");
    const [participants, setParticipants] = useState<string[]>([]);
    const [participantInput, setParticipantInput] = useState("");

    function addParticipant() {
        const value = participantInput.trim().replace(/,$/, "");
        if (value && !participants.includes(value)) {
            setParticipants([...participants, value]);
        }
        setParticipantInput("");
    }

    function handleParticipantKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addParticipant();
        } else if (e.key === "Backspace" && !participantInput && participants.length > 0) {
            setParticipants(participants.slice(0, -1));
        }
    }

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!title.trim()) {
            setError("Please enter a meeting title.");
            return;
        }

        setError("");
        setIsSubmitting(true);
        try {
            const meeting = await createMeeting(title.trim());
            router.push(`/meetings/${meeting.id}`);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                // Expired session: same behaviour as AuthGuard
                clearSession();
                router.replace("/login");
                return;
            }
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setIsSubmitting(false);
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <Link href="/meetings" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold">
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m15 18-6-6 6-6" />
                    </svg>
                    Meetings
                </Link>
                <h1 className="page-title">New meeting</h1>
                <p className="page-subtitle">Name your meeting, then record it. The analysis starts automatically when the recording stops.</p>
            </div>

            <div className="flex flex-col items-start gap-6 lg:flex-row">
                {/* ===== Form ===== */}
                <form onSubmit={handleSubmit} noValidate className="card w-full flex-1 overflow-hidden">
                    <section className="flex flex-col gap-4 border-b border-line p-6 sm:p-7">
                        <h2 className="text-lg font-bold text-ink">Details</h2>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="title" className="label">Meeting title *</label>
                            <input
                                id="title"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Sprint planning – week 43"
                                required
                                maxLength={200}
                                aria-invalid={Boolean(error) && !title.trim()}
                                className="input"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="flex flex-col gap-2">
                                <label htmlFor="date" className="label">Date</label>
                                <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" />
                            </div>
                            <div className="flex flex-col gap-2">
                                <label htmlFor="language" className="label">Spoken language</label>
                                <select id="language" value={language} onChange={(e) => setLanguage(e.target.value)} className="input">
                                    {LANGUAGES.map((lang) => (
                                        <option key={lang.value} value={lang.value}>
                                            {lang.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="participants" className="label">Participants</label>
                            <div className="flex min-h-[46px] flex-wrap items-center gap-2 rounded-btn border border-line-strong bg-surface px-2 py-1.5 focus-within:border-violet focus-within:ring-[3px] focus-within:ring-status-processing-bg">
                                {participants.map((participant) => (
                                    <span key={participant} className="inline-flex items-center gap-1.5 rounded-badge bg-violet-soft px-2.5 py-1 text-sm font-semibold text-ink">
                                        {participant}
                                        <button
                                            type="button"
                                            onClick={() => setParticipants(participants.filter((p) => p !== participant))}
                                            aria-label={`Remove ${participant}`}
                                            className="text-muted hover:text-ink"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                                <input
                                    id="participants"
                                    value={participantInput}
                                    onChange={(e) => setParticipantInput(e.target.value)}
                                    onKeyDown={handleParticipantKeyDown}
                                    onBlur={addParticipant}
                                    placeholder="Add an email…"
                                    className="min-w-[160px] flex-1 bg-transparent px-1.5 text-[15px] text-ink placeholder:text-muted focus:outline-none"
                                />
                            </div>
                        </div>
                    </section>

                    <section className="flex flex-col gap-4 p-6 sm:p-7">
                        <h2 className="text-lg font-bold text-ink">Recording</h2>

                        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-line-strong bg-subtle px-5 py-10 text-center">
                            <span className="flex h-[52px] w-[52px] items-center justify-center rounded-card bg-violet-soft text-ink">
                                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="9" y="3" width="6" height="11" rx="3" />
                                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                                </svg>
                            </span>
                            <p className="text-[17px] font-bold text-ink">Record your meeting</p>
                            {/* The live recording is wired in a later branch */}
                            <button type="button" disabled aria-describedby="recording-hint" className="btn-outline cursor-not-allowed opacity-60 hover:bg-surface">
                                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-brand-red" />
                                Start recording
                            </button>
                            <p id="recording-hint" className="text-sm text-muted">
                                Coming soon: create the meeting first, recording will be available here.
                            </p>
                        </div>
                    </section>

                    <div className="flex flex-col gap-3 border-t border-line p-6 sm:flex-row sm:items-center sm:justify-end sm:p-7">
                        {error && (
                            <p role="alert" className="rounded-btn bg-status-error-bg px-4 py-2.5 text-sm font-medium text-status-error-text sm:mr-auto">
                                {error}
                            </p>
                        )}
                        <Link href="/meetings" className="btn-outline">
                            Cancel
                        </Link>
                        <button type="submit" disabled={isSubmitting} className="btn-primary disabled:opacity-60">
                            {isSubmitting ? "Creating…" : "Create meeting"}
                        </button>
                    </div>
                </form>

                {/* ===== What happens next ===== */}
                <aside className="card flex w-full flex-col gap-5 p-6 lg:w-[350px]">
                    <h2 className="text-lg font-bold text-ink">What happens next</h2>

                    <ol className="flex flex-col">
                        {STEPS.map((step, index) => {
                            const active = index === 0;
                            const isLast = index === STEPS.length - 1;

                            return (
                                <li key={step.title} className="relative flex gap-3.5 pb-5 last:pb-0">
                                    {!isLast && <span aria-hidden="true" className="absolute top-8 bottom-1 left-[13px] w-px bg-line-strong" />}
                                    <span
                                        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                            active ? "bg-violet text-white" : "border border-line-strong bg-surface text-muted"
                                        }`}
                                    >
                                        {index + 1}
                                    </span>
                                    <div className="flex flex-col">
                                        <span className="text-[15px] font-bold text-ink">{step.title}</span>
                                        <span className="text-sm text-muted">{step.description}</span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>

                    <p className="flex gap-3 rounded-card bg-violet-soft p-4 text-sm text-ink">
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
                            <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
                            <path d="m9 12 2 2 4-4" />
                        </svg>
                        No task is sent to Trello without your approval.
                    </p>
                </aside>
            </div>
        </div>
    );
}
