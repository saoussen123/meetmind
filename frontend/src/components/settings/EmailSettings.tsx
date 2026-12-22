"use client";

import { useEffect, useId, useState } from "react";
import { ApiError, getUserSettings, updateUserSettings } from "@/lib/api";

type EmailSettingsProps = {
    onUnauthorized: () => void;
    onMessage: (message: { text: string; error: boolean }) => void;
};

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; emailAssignees: boolean };

function messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

const mailIcon = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
    </svg>
);

// "Email assignees when tasks are approved" (GET / PATCH /users/me/settings), on by default
export default function EmailSettings({ onUnauthorized, onMessage }: EmailSettingsProps) {
    const id = useId();
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getUserSettings()
            .then((settings) => {
                if (!cancelled) setState({ status: "ready", emailAssignees: settings.emailAssignees });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    onUnauthorized();
                    return;
                }
                setState({ status: "error", message: messageOf(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [onUnauthorized]);

    async function toggle(emailAssignees: boolean) {
        setIsSaving(true);
        try {
            const saved = await updateUserSettings({ emailAssignees });
            setState({ status: "ready", emailAssignees: saved.emailAssignees });
            onMessage({
                text: saved.emailAssignees ? "Assignees will be emailed when you approve tasks." : "Assignees will no longer be emailed.",
                error: false,
            });
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                onUnauthorized();
                return;
            }
            onMessage({ text: messageOf(error), error: true });
        } finally {
            setIsSaving(false);
        }
    }

    const enabled = state.status === "ready" && state.emailAssignees;

    return (
        <section aria-labelledby={`${id}-title`} className="card flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex items-start gap-3">
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-accent-soft text-accent">
                    {mailIcon}
                </span>
                <div className="flex flex-col gap-0.5">
                    <h2 id={`${id}-title`} className="text-lg font-bold text-ink">
                        Email notifications
                    </h2>
                    <p className="text-sm text-muted">Each assignee gets their task by email, with its Trello card when there is one.</p>
                </div>
            </div>

            {state.status === "loading" && <p className="text-sm text-muted">Loading…</p>}
            {state.status === "error" && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {state.message}
                </p>
            )}
            {state.status === "ready" && (
                <div className="flex items-center justify-between gap-4 rounded-card border border-line bg-subtle px-4 py-3">
                    <div className="flex flex-col gap-0.5">
                        <span id={`${id}-label`} className="text-[15px] font-semibold text-ink">
                            Email assignees when tasks are approved
                        </span>
                        <span id={`${id}-hint`} className="text-[13px] text-muted">
                            Only participants with an email in the meeting can be emailed.
                        </span>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-labelledby={`${id}-label`}
                        aria-describedby={`${id}-hint`}
                        disabled={isSaving}
                        onClick={() => void toggle(!enabled)}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-soft disabled:opacity-60 ${enabled ? "bg-accent" : "bg-line-strong"}`}
                    >
                        <span
                            aria-hidden="true"
                            className={`inline-block h-5 w-5 rounded-full bg-surface shadow transition-transform ${enabled ? "translate-x-6" : "translate-x-1"}`}
                        />
                    </button>
                </div>
            )}
        </section>
    );
}
