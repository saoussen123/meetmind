"use client";

import { useEffect, useState } from "react";
import { useUpdateCurrentUser } from "@/components/layout/AuthGuard";
import ReadOnlyInput from "@/components/ui/ReadOnlyInput";
import { ApiError, getProfile, updateProfile } from "@/lib/api";
import { logout } from "@/lib/auth";
import type { UserProfile } from "@/types";

type AccountSettingsProps = {
    onUnauthorized: () => void;
    onMessage: (message: { text: string; error: boolean }) => void;
};

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; profile: UserProfile };

type FieldErrors = { name?: string; jobTitle?: string; form?: string };

// A job title only describes the person: it gives no permission (that is the role in the workspace)
const JOB_TITLE_SUGGESTIONS = ["Engineer", "Developer", "Designer", "QA", "Product owner"];
const JOB_TITLE_MAX_LENGTH = 50;
const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 60;

function messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

// The name as typed in the field: "First Last" ("" when the account has none)
function nameOf(profile: UserProfile): string {
    return [profile.firstName, profile.lastName].filter(Boolean).join(" ");
}

// Same rules as PATCH /users/me, checked before sending
function validate(name: string, jobTitle: string): FieldErrors {
    const errors: FieldErrors = {};
    if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
        errors.name = `The name must be ${NAME_MIN_LENGTH} to ${NAME_MAX_LENGTH} characters.`;
    }
    if (jobTitle.length > JOB_TITLE_MAX_LENGTH) {
        errors.jobTitle = `The job title must be at most ${JOB_TITLE_MAX_LENGTH} characters.`;
    }
    return errors;
}

// Settings → Account: name and job title (one Save), email (read-only), log out
export default function AccountSettings({ onUnauthorized, onMessage }: AccountSettingsProps) {
    const updateCurrentUser = useUpdateCurrentUser();
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const [name, setName] = useState("");
    const [jobTitle, setJobTitle] = useState("");
    const [errors, setErrors] = useState<FieldErrors>({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getProfile()
            .then((profile) => {
                if (cancelled) return;
                setState({ status: "ready", profile });
                setName(nameOf(profile));
                setJobTitle(profile.jobTitle ?? "");
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setState({ status: "error", message: messageOf(err) });
            });
        return () => {
            cancelled = true;
        };
    }, [attempt, onUnauthorized]);

    if (state.status === "loading") {
        return (
            <div className="card px-5 py-10 text-center">
                <p role="status" className="text-[15px] text-muted">
                    Loading your account…
                </p>
            </div>
        );
    }

    if (state.status === "error") {
        return (
            <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <p className="text-[15px] font-medium text-danger">{state.message}</p>
                <button
                    type="button"
                    onClick={() => {
                        setState({ status: "loading" });
                        setAttempt((n) => n + 1);
                    }}
                    className="btn-outline"
                >
                    Retry
                </button>
            </div>
        );
    }

    const { profile } = state;
    // Collapsed like the API does ("Ada   Lovelace" is saved as "Ada Lovelace")
    const trimmedName = name.trim().replace(/\s+/g, " ");
    const trimmedJobTitle = jobTitle.trim();
    const nameChanged = trimmedName !== nameOf(profile);
    const jobTitleChanged = trimmedJobTitle !== (profile.jobTitle ?? "");
    const changed = nameChanged || jobTitleChanged;

    async function save(event: React.FormEvent) {
        event.preventDefault();
        if (!changed) return;
        const found = validate(trimmedName, trimmedJobTitle);
        setErrors(found);
        if (found.name || found.jobTitle) return;

        setSaving(true);
        try {
            const saved = await updateProfile({
                ...(nameChanged ? { name: trimmedName } : {}),
                ...(jobTitleChanged ? { jobTitle: trimmedJobTitle || null } : {}),
            });
            setState({ status: "ready", profile: saved });
            setName(nameOf(saved));
            setJobTitle(saved.jobTitle ?? "");
            // The header (and the members list when it is opened) show the new name right away
            updateCurrentUser(saved);
            onMessage({ text: "Profile updated", error: false });
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            // The API message names the field it is about ("The name must be…", "The job title must be…")
            const message = messageOf(err);
            if (/job title/i.test(message)) setErrors({ jobTitle: message });
            else if (/\bname\b/i.test(message)) setErrors({ name: message });
            else setErrors({ form: message });
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <section aria-labelledby="account-title" className="card flex flex-col gap-5 p-6 sm:p-7">
                <h2 id="account-title" className="text-lg font-bold text-ink">
                    Account
                </h2>

                <form onSubmit={save} noValidate className="flex flex-col gap-5">
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <label htmlFor="account-name" className="label">
                                Name
                            </label>
                            <input
                                id="account-name"
                                value={name}
                                onChange={(e) => {
                                    setName(e.target.value);
                                    if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                                }}
                                maxLength={NAME_MAX_LENGTH + 20 /* the error explains the limit */}
                                autoComplete="name"
                                aria-invalid={Boolean(errors.name)}
                                aria-describedby={errors.name ? "account-name-error" : undefined}
                                className="input"
                            />
                            {errors.name && (
                                <p id="account-name-error" role="alert" className="text-sm font-medium text-danger">
                                    {errors.name}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="account-email" className="label">
                                Email
                            </label>
                            <ReadOnlyInput id="account-email" value={profile.email} describedBy="account-email-hint" />
                            <p id="account-email-hint" className="text-sm text-muted">
                                {profile.googleSignIn ? "Managed by your Google account." : "Your email is used to sign in. It can't be changed here."}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col gap-2">
                        <label htmlFor="account-job-title" className="label">
                            Job title
                        </label>
                        <input
                            id="account-job-title"
                            value={jobTitle}
                            onChange={(e) => {
                                setJobTitle(e.target.value);
                                if (errors.jobTitle) setErrors((current) => ({ ...current, jobTitle: undefined }));
                            }}
                            list="job-title-suggestions"
                            maxLength={JOB_TITLE_MAX_LENGTH}
                            placeholder="e.g. Developer"
                            aria-invalid={Boolean(errors.jobTitle)}
                            aria-describedby={errors.jobTitle ? "job-title-error" : "job-title-hint"}
                            className="input max-w-[420px]"
                        />
                        <datalist id="job-title-suggestions">
                            {JOB_TITLE_SUGGESTIONS.map((title) => (
                                <option key={title} value={title} />
                            ))}
                        </datalist>
                        {errors.jobTitle ? (
                            <p id="job-title-error" role="alert" className="text-sm font-medium text-danger">
                                {errors.jobTitle}
                            </p>
                        ) : (
                            <p id="job-title-hint" className="text-sm text-muted">
                                Shown under your name in the members list. It does not change what you can do.
                            </p>
                        )}
                    </div>

                    {errors.form && (
                        <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                            {errors.form}
                        </p>
                    )}

                    <div>
                        <button type="submit" disabled={saving || !changed} className="btn-primary disabled:opacity-60">
                            {saving ? "Saving…" : "Save changes"}
                        </button>
                    </div>
                </form>
            </section>

            <section aria-labelledby="logout-title" className="card flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7">
                <div className="flex flex-col gap-0.5">
                    <h2 id="logout-title" className="text-lg font-bold text-ink">
                        Log out
                    </h2>
                    <p className="text-[15px] text-muted">Sign out of MeetMind on this browser.</p>
                </div>
                <button type="button" onClick={logout} className="btn-outline">
                    Log out
                </button>
            </section>
        </div>
    );
}
