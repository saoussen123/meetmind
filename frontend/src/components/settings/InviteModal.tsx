"use client";

import { useState } from "react";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import Modal from "@/components/ui/Modal";
import ReadOnlyInput from "@/components/ui/ReadOnlyInput";
import { ApiError, createInvite } from "@/lib/api";
import { ROLE_LABELS, ROLE_OPTIONS } from "@/lib/roles";
import type { CreatedInvite, WorkspaceRole } from "@/types";

type InviteModalProps = {
    open: boolean;
    onClose: () => void;
    onUnauthorized: () => void;
};

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

// What happened to the optional email
function emailStatusText(invite: CreatedInvite): { text: string; error: boolean } | null {
    switch (invite.emailStatus) {
        case "sent":
            return { text: `The invite was emailed to ${invite.email}.`, error: false };
        case "failed":
            return { text: `The email to ${invite.email} could not be sent. Share the link yourself.`, error: true };
        case "not_configured":
            return { text: "Emails are not set up on this server. Share the link yourself.", error: true };
        default:
            return null;
    }
}

// "+ Invite people": a role, an optional email, then a link to share (valid 7 days, used once)
export default function InviteModal({ open, onClose, onUnauthorized }: InviteModalProps) {
    const { active } = useWorkspace();
    const [role, setRole] = useState<WorkspaceRole>("member");
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [creating, setCreating] = useState(false);
    const [invite, setInvite] = useState<CreatedInvite | null>(null);
    const [copied, setCopied] = useState(false);

    function reset() {
        setRole("member");
        setEmail("");
        setError("");
        setInvite(null);
        setCopied(false);
    }

    function close() {
        reset();
        onClose();
    }

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        const trimmed = email.trim();
        if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            setError("Enter a valid email address, or leave it empty.");
            return;
        }
        setCreating(true);
        setError("");
        try {
            setInvite(await createInvite(active.id, { role, ...(trimmed ? { email: trimmed } : {}) }));
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
        } finally {
            setCreating(false);
        }
    }

    async function copy() {
        if (!invite) return;
        try {
            await navigator.clipboard.writeText(invite.url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            setError("Copy failed: select the link and copy it.");
        }
    }

    const status = invite ? emailStatusText(invite) : null;

    return (
        <Modal
            open={open}
            onClose={close}
            title={`Invite people to ${active.name}`}
            dismissible={!creating}
            footer={
                invite ? (
                    <>
                        <button type="button" onClick={reset} className="btn-outline">
                            Invite someone else
                        </button>
                        <button type="button" onClick={close} className="btn-primary">
                            Done
                        </button>
                    </>
                ) : (
                    <>
                        <button type="button" onClick={close} disabled={creating} className="btn-outline disabled:opacity-60">
                            Cancel
                        </button>
                        <button type="submit" form="invite-form" disabled={creating} className="btn-primary disabled:opacity-60">
                            {creating ? "Creating…" : "Create invite link"}
                        </button>
                    </>
                )
            }
        >
            {invite ? (
                <div className="flex flex-col gap-4">
                    <p className="text-[15px] text-ink">
                        Anyone who opens this link can join as <strong className="font-bold">{ROLE_LABELS[invite.role]}</strong>
                        {invite.email && (
                            <>
                                {" "}
                                with the account <strong className="font-bold">{invite.email}</strong>
                            </>
                        )}
                        . It works once, until {dayFormat.format(new Date(invite.expiresAt))}.
                    </p>
                    <div className="flex flex-col gap-2">
                        <label htmlFor="invite-link" className="label">
                            Invite link
                        </label>
                        <div className="flex gap-2">
                            <ReadOnlyInput
                                id="invite-link"
                                value={invite.url}
                                onFocus={(e) => e.target.select()}
                                wrapperClassName="min-w-0 flex-1"
                                className="font-mono text-[13px]"
                            />
                            <button type="button" onClick={() => void copy()} className="btn-outline shrink-0">
                                {copied ? "Copied" : "Copy"}
                            </button>
                        </div>
                        <p role="status" className="sr-only">
                            {copied ? "Link copied" : ""}
                        </p>
                    </div>
                    {status && (
                        <p className={`rounded-btn px-4 py-2.5 text-sm font-medium ${status.error ? "bg-status-review-bg text-status-review-text" : "bg-status-done-bg text-status-done-text"}`}>
                            {status.text}
                        </p>
                    )}
                    {error && (
                        <p role="alert" className="text-sm font-medium text-danger">
                            {error}
                        </p>
                    )}
                </div>
            ) : (
                <form id="invite-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
                    <fieldset className="flex flex-col gap-2">
                        <legend className="label mb-2">Role</legend>
                        {ROLE_OPTIONS.map((option) => (
                            <label
                                key={option.value}
                                className={`flex cursor-pointer items-start gap-3 rounded-btn border-[1.5px] px-4 py-3 ${
                                    role === option.value ? "border-accent bg-accent-soft" : "border-line bg-surface hover:bg-subtle"
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="invite-role"
                                    value={option.value}
                                    checked={role === option.value}
                                    onChange={() => setRole(option.value)}
                                    className="mt-1 accent-accent"
                                />
                                <span className="flex flex-col">
                                    <span className="text-[15px] font-bold text-ink">{option.label}</span>
                                    <span className="text-sm text-muted">{option.description}</span>
                                </span>
                            </label>
                        ))}
                    </fieldset>

                    <div className="flex flex-col gap-2">
                        <label htmlFor="invite-email" className="label">
                            Email <span className="font-normal text-muted">(optional)</span>
                        </label>
                        <input
                            id="invite-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            aria-invalid={Boolean(error)}
                            aria-describedby="invite-email-hint"
                            className="input"
                        />
                        <p id="invite-email-hint" className="text-sm text-muted">
                            With an email, MeetMind sends the invite and only that account can accept it. Without, you get a link to share.
                        </p>
                    </div>

                    {error && (
                        <p role="alert" className="text-sm font-medium text-danger">
                            {error}
                        </p>
                    )}
                </form>
            )}
        </Modal>
    );
}
