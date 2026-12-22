"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/components/layout/AuthGuard";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import InviteModal from "@/components/settings/InviteModal";
import ManagerOnlyNote from "@/components/ui/ManagerOnlyNote";
import Modal from "@/components/ui/Modal";
import ReadOnlyInput from "@/components/ui/ReadOnlyInput";
import RoleBadge from "@/components/ui/RoleBadge";
import { ApiError, getMembers, removeMember, renameWorkspace, updateMemberRole } from "@/lib/api";
import { plural } from "@/lib/dates";
import { initialsOf } from "@/lib/people";
import { MANAGER_ONLY_SETTINGS, ROLE_OPTIONS } from "@/lib/roles";
import { onWorkspaceCardHighlight, takeWorkspaceCardHighlight } from "@/lib/workspace";
import type { WorkspaceMember, WorkspaceRole } from "@/types";

type SettingsProps = {
    onUnauthorized: () => void;
    onMessage: (message: { text: string; error: boolean }) => void;
};

type MembersState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; members: WorkspaceMember[] };

function messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

const usersIcon = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
);

// Settings → Workspace: the name, the members and their roles, invites (project manager), leave (everyone)
export default function WorkspaceSettings({ onUnauthorized, onMessage }: SettingsProps) {
    const router = useRouter();
    const user = useCurrentUser();
    const { active, isManager, refresh } = useWorkspace();
    const [members, setMembers] = useState<MembersState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [removing, setRemoving] = useState<WorkspaceMember | null>(null);
    const [leaving, setLeaving] = useState(false);
    const [savingRoleOf, setSavingRoleOf] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        getMembers(active.id)
            .then((list) => {
                if (!cancelled) setMembers({ status: "ready", members: list });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    onUnauthorized();
                    return;
                }
                setMembers({ status: "error", message: messageOf(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [active.id, attempt, onUnauthorized]);

    async function changeRole(member: WorkspaceMember, role: WorkspaceRole) {
        setSavingRoleOf(member.userId);
        try {
            const saved = await updateMemberRole(active.id, member.userId, role);
            setMembers((current) =>
                current.status === "ready" ? { ...current, members: current.members.map((m) => (m.userId === saved.userId ? saved : m)) } : current,
            );
            onMessage({ text: `${member.name} is now ${ROLE_OPTIONS.find((o) => o.value === role)?.label}.`, error: false });
            // My own role changed: the whole app follows (sidebar badge, hidden actions)
            if (member.userId === user.id) await refresh();
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                onUnauthorized();
                return;
            }
            // e.g. 409: the workspace would be left without a project manager
            onMessage({ text: messageOf(error), error: true });
        } finally {
            setSavingRoleOf(null);
        }
    }

    const list = members.status === "ready" ? members.members : [];
    const me = list.find((m) => m.userId === user.id);

    return (
        <div className="flex flex-col gap-6">
            <WorkspaceNameCard onUnauthorized={onUnauthorized} onMessage={onMessage} />

            <section aria-labelledby="members-title" className="card flex flex-col gap-5 p-6 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-accent-soft text-accent">
                            {usersIcon}
                        </span>
                        <div className="flex flex-col gap-0.5">
                            <h2 id="members-title" className="text-lg font-bold text-ink">
                                Members
                            </h2>
                            <p className="text-[15px] text-muted">
                                {members.status === "ready" ? `${plural(list.length, "member")} in ${active.name}.` : "The people of this workspace and their roles."}
                            </p>
                        </div>
                    </div>
                    {isManager && (
                        <button type="button" onClick={() => setInviteOpen(true)} className="btn-primary h-10 px-4">
                            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                <path d="M12 5v14M5 12h14" />
                            </svg>
                            Invite people
                        </button>
                    )}
                </div>

                {members.status === "loading" && (
                    <p role="status" className="text-[15px] text-muted">
                        Loading the members…
                    </p>
                )}

                {members.status === "error" && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-[15px] font-medium text-danger">{members.message}</p>
                        <button
                            type="button"
                            onClick={() => {
                                setMembers({ status: "loading" });
                                setAttempt((n) => n + 1);
                            }}
                            className="btn-outline"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {members.status === "ready" && (
                    <ul className="flex flex-col">
                        {list.map((member) => {
                            const isMe = member.userId === user.id;
                            return (
                                <li key={member.userId} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line py-3.5 first:border-t-0 first:pt-0">
                                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">
                                        {initialsOf(member.name)}
                                    </span>
                                    <div className="flex min-w-[12rem] flex-1 flex-col">
                                        <span className="text-[15px] font-bold text-ink">
                                            {member.name}
                                            {isMe && <span className="font-semibold text-muted"> (you)</span>}
                                        </span>
                                        {member.jobTitle && <span className="text-sm text-ink">{member.jobTitle}</span>}
                                        <span className="truncate text-sm text-muted">{member.email}</span>
                                    </div>

                                    {isManager ? (
                                        <div className="flex items-center gap-3">
                                            <label htmlFor={`role-${member.userId}`} className="sr-only">
                                                Role of {member.name}
                                            </label>
                                            <select
                                                id={`role-${member.userId}`}
                                                value={member.role}
                                                disabled={savingRoleOf === member.userId}
                                                onChange={(e) => void changeRole(member, e.target.value as WorkspaceRole)}
                                                className="input h-10 w-auto py-0 disabled:opacity-60"
                                            >
                                                {ROLE_OPTIONS.map((option) => (
                                                    <option key={option.value} value={option.value}>
                                                        {option.label}
                                                    </option>
                                                ))}
                                            </select>
                                            {!isMe && (
                                                <button
                                                    type="button"
                                                    onClick={() => setRemoving(member)}
                                                    aria-label={`Remove ${member.name} from the workspace`}
                                                    className="btn-danger-outline h-10 px-4"
                                                >
                                                    Remove
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        <RoleBadge role={member.role} />
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            {!isManager && <ManagerOnlyNote>{MANAGER_ONLY_SETTINGS}</ManagerOnlyNote>}

            {me && (
                <section aria-labelledby="leave-title" className="card flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7">
                    <div className="flex flex-col gap-0.5">
                        <h2 id="leave-title" className="text-lg font-bold text-ink">
                            Leave workspace
                        </h2>
                        <p className="text-[15px] text-muted">You will lose access to its meetings and tasks until you are invited again.</p>
                    </div>
                    <button type="button" onClick={() => setLeaving(true)} className="btn-danger-outline">
                        Leave workspace
                    </button>
                </section>
            )}

            {isManager && <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} onUnauthorized={onUnauthorized} />}

            <ConfirmModal
                open={removing !== null}
                title="Remove member"
                confirmLabel="Remove"
                onClose={() => setRemoving(null)}
                onConfirm={async () => {
                    if (!removing) return;
                    await removeMember(active.id, removing.userId);
                    setMembers((current) => (current.status === "ready" ? { ...current, members: current.members.filter((m) => m.userId !== removing.userId) } : current));
                    onMessage({ text: `${removing.name} was removed from ${active.name}.`, error: false });
                    setRemoving(null);
                }}
                onUnauthorized={onUnauthorized}
            >
                <p className="text-[15px] text-ink">
                    Remove <strong className="font-bold">{removing?.name}</strong> from {active.name}? Their tasks stay, but are no longer linked to them.
                </p>
            </ConfirmModal>

            <ConfirmModal
                open={leaving}
                title="Leave workspace"
                confirmLabel="Leave workspace"
                onClose={() => setLeaving(false)}
                onConfirm={async () => {
                    await removeMember(active.id, user.id);
                    setLeaving(false);
                    router.replace("/dashboard");
                    // The provider then opens another of my workspaces (or asks to create one)
                    await refresh();
                }}
                onUnauthorized={onUnauthorized}
            >
                <p className="text-[15px] text-ink">
                    Leave <strong className="font-bold">{active.name}</strong>? You will need a new invite to come back.
                </p>
            </ConfirmModal>
        </div>
    );
}

// The workspace name: editable by the project manager, read-only for the others
function WorkspaceNameCard({ onUnauthorized, onMessage }: SettingsProps) {
    const { active, role, isManager, refresh } = useWorkspace();
    const [name, setName] = useState(active.name);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const changed = name.trim() !== active.name;
    // "Workspace settings" in the header menu: a 2px accent ring that fades after about a second
    const [highlighted, setHighlighted] = useState(false);

    useEffect(() => {
        let fade: ReturnType<typeof setTimeout> | undefined;
        function highlight() {
            if (!takeWorkspaceCardHighlight()) return;
            setHighlighted(true);
            clearTimeout(fade);
            fade = setTimeout(() => setHighlighted(false), 1000);
        }
        // Requested before this tab was shown, or while it is shown
        const first = setTimeout(highlight, 0);
        const unsubscribe = onWorkspaceCardHighlight(highlight);
        return () => {
            clearTimeout(first);
            clearTimeout(fade);
            unsubscribe();
        };
    }, []);

    async function save(event: React.FormEvent) {
        event.preventDefault();
        if (!name.trim()) {
            setError("The workspace needs a name.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            await renameWorkspace(active.id, name.trim());
            await refresh();
            onMessage({ text: "Workspace renamed.", error: false });
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(messageOf(err));
        } finally {
            setSaving(false);
        }
    }

    return (
        <section
            aria-labelledby="workspace-title"
            className={`card flex flex-col gap-5 p-6 ring-accent transition-shadow duration-700 sm:p-7 ${highlighted ? "ring-2" : "ring-0"}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="workspace-title" className="text-lg font-bold text-ink">
                    Workspace
                </h2>
                <span className="flex items-center gap-2 text-sm text-muted">
                    Your role <RoleBadge role={role} />
                </span>
            </div>

            {isManager ? (
                <form onSubmit={save} noValidate className="flex flex-col gap-2">
                    <label htmlFor="workspace-name" className="label">
                        Name
                    </label>
                    <div className="flex flex-wrap gap-3">
                        <input
                            id="workspace-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={60}
                            aria-invalid={Boolean(error)}
                            aria-describedby={error ? "workspace-name-error" : undefined}
                            className="input max-w-[420px] flex-1"
                        />
                        <button type="submit" disabled={saving || !changed} className="btn-primary disabled:opacity-60">
                            {saving ? "Saving…" : "Save"}
                        </button>
                    </div>
                    {error && (
                        <p id="workspace-name-error" role="alert" className="text-sm font-medium text-danger">
                            {error}
                        </p>
                    )}
                </form>
            ) : (
                <div className="flex flex-col gap-2">
                    <label htmlFor="workspace-name" className="label">
                        Name
                    </label>
                    <ReadOnlyInput id="workspace-name" value={active.name} wrapperClassName="max-w-[420px]" />
                </div>
            )}
        </section>
    );
}

type ConfirmModalProps = {
    open: boolean;
    title: string;
    confirmLabel: string;
    onClose: () => void;
    onConfirm: () => Promise<void>;
    onUnauthorized: () => void;
    children: React.ReactNode;
};

// "Remove member" / "Leave workspace": the error (e.g. the last project manager) stays in the dialog
function ConfirmModal({ open, title, confirmLabel, onClose, onConfirm, onUnauthorized, children }: ConfirmModalProps) {
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    function close() {
        setError("");
        onClose();
    }

    async function confirm() {
        setBusy(true);
        setError("");
        try {
            await onConfirm();
            setError("");
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(messageOf(err));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal
            open={open}
            onClose={close}
            title={title}
            dismissible={!busy}
            footer={
                <>
                    <button type="button" onClick={close} disabled={busy} className="btn-outline disabled:opacity-60">
                        Cancel
                    </button>
                    <button type="button" onClick={() => void confirm()} disabled={busy} className="btn-danger disabled:opacity-60">
                        {busy ? "Please wait…" : confirmLabel}
                    </button>
                </>
            }
        >
            <div className="flex flex-col gap-3">
                {children}
                {error && (
                    <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                        {error}
                    </p>
                )}
            </div>
        </Modal>
    );
}
