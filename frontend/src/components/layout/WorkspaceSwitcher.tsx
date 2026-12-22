"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import Modal from "@/components/ui/Modal";
import RoleBadge from "@/components/ui/RoleBadge";
import { ApiError } from "@/lib/api";
import { requestWorkspaceCardHighlight, workspaceInitials } from "@/lib/workspace";

// 20px tile with the workspace's initials
function InitialsTile({ name }: { name: string }) {
    return (
        <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-btn bg-accent-soft text-[10px] font-bold text-accent">
            {workspaceInitials(name)}
        </span>
    );
}

const checkIcon = (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-accent">
        <path d="M20 6 9 17l-5-5" />
    </svg>
);

// The focusable entries of the menu, in order (workspaces, Create workspace, Workspace settings)
function menuItems(menu: HTMLElement | null): HTMLElement[] {
    return menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')) : [];
}

// In the header, after the logo: "/ [tile] Workspace name [role] ▾", and a menu to switch or create a workspace
export default function WorkspaceSwitcher() {
    const router = useRouter();
    const { workspaces, active, switchTo, create } = useWorkspace();
    const [open, setOpen] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const menuId = useId();

    function close(focusTrigger: boolean) {
        setOpen(false);
        if (focusTrigger) triggerRef.current?.focus();
    }

    // Outside click closes; on open the focus goes to the current workspace
    useEffect(() => {
        if (!open) return;
        const items = menuItems(menuRef.current);
        (items.find((item) => item.getAttribute("aria-checked") === "true") ?? items[0])?.focus();

        function onPointerDown(event: MouseEvent) {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        }
        document.addEventListener("mousedown", onPointerDown);
        return () => document.removeEventListener("mousedown", onPointerDown);
    }, [open]);

    // ↑ ↓ Home End move between the entries · Esc closes (focus back on the button) · Tab closes
    function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
        const items = menuItems(menuRef.current);
        const index = items.indexOf(document.activeElement as HTMLElement);
        let next: number | null = null;
        if (event.key === "ArrowDown") next = (index + 1) % items.length;
        else if (event.key === "ArrowUp") next = (index - 1 + items.length) % items.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = items.length - 1;
        else if (event.key === "Escape") {
            event.preventDefault();
            close(true);
            return;
        } else if (event.key === "Tab") {
            setOpen(false);
            return;
        }
        if (next !== null) {
            event.preventDefault();
            items[next]?.focus();
        }
    }

    return (
        <div ref={rootRef} className="relative flex min-w-0 items-center gap-2 sm:gap-3">
            <span aria-hidden="true" className="text-xl font-light text-line-strong select-none">
                /
            </span>

            <button
                ref={triggerRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                aria-label={`Workspace: ${active.name}. Switch workspace`}
                onClick={() => setOpen((value) => !value)}
                onKeyDown={(event) => {
                    if (event.key === "ArrowDown" && !open) {
                        event.preventDefault();
                        setOpen(true);
                    }
                }}
                className="flex min-w-0 items-center gap-2 rounded-btn border border-line px-2 py-1.5 hover:bg-subtle focus:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-soft focus-visible:border-accent"
            >
                <InitialsTile name={active.name} />
                <span title={active.name} className="max-w-[140px] truncate text-sm font-medium text-ink sm:max-w-[220px]">
                    {active.name}
                </span>
                <RoleBadge role={active.role} className="hidden md:inline-flex" />
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}>
                    <path d="m6 9 6 6 6-6" />
                </svg>
            </button>

            {open && (
                <div
                    ref={menuRef}
                    id={menuId}
                    role="menu"
                    aria-label="Workspaces"
                    onKeyDown={onMenuKeyDown}
                    className="absolute top-full left-0 z-30 mt-2 w-[260px] rounded-card border border-line bg-surface p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                >
                    <p aria-hidden="true" className="px-2.5 pt-1.5 pb-2 text-xs font-bold tracking-wide text-muted uppercase">
                        Workspaces
                    </p>
                    <div role="group" aria-label="Your workspaces" className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
                        {workspaces.map((workspace) => {
                            const current = workspace.id === active.id;
                            return (
                                <button
                                    key={workspace.id}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={current}
                                    tabIndex={-1}
                                    onClick={() => {
                                        close(true);
                                        if (!current) switchTo(workspace.id);
                                    }}
                                    className={`flex w-full items-center gap-2.5 rounded-btn px-2.5 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                                        current ? "bg-sidebar-active" : "hover:bg-subtle focus-visible:bg-subtle"
                                    }`}
                                >
                                    <InitialsTile name={workspace.name} />
                                    <span title={workspace.name} className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                                        {workspace.name}
                                    </span>
                                    <RoleBadge role={workspace.role} short />
                                    {current ? checkIcon : <span aria-hidden="true" className="w-4 shrink-0" />}
                                </button>
                            );
                        })}
                    </div>

                    <div className="my-1.5 border-t border-line" />

                    <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => {
                            close(false);
                            setCreateOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-btn px-2.5 py-2 text-left text-sm font-semibold text-accent hover:bg-subtle focus:outline-none focus-visible:bg-subtle focus-visible:ring-2 focus-visible:ring-accent"
                    >
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M12 5v14M5 12h14" />
                        </svg>
                        Create workspace
                    </button>
                    <Link
                        href="/settings?tab=workspace"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={(event) => {
                            close(false);
                            // Already on Settings: show the Workspace tab, back to the top, and point at the card
                            if (window.location.pathname === "/settings") {
                                event.preventDefault();
                                router.replace("/settings?tab=workspace", { scroll: false });
                                window.scrollTo({ top: 0, behavior: "smooth" });
                                requestWorkspaceCardHighlight();
                            }
                        }}
                        className="flex w-full items-center gap-2.5 rounded-btn px-2.5 py-2 text-sm font-semibold text-ink no-underline hover:bg-subtle hover:text-ink focus:outline-none focus-visible:bg-subtle focus-visible:ring-2 focus-visible:ring-accent"
                    >
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="3" />
                            <path d="M12 2v3M12 19v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M2 12h3M19 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" />
                        </svg>
                        Workspace settings
                    </Link>
                </div>
            )}

            <CreateWorkspaceModal open={createOpen} onClose={() => setCreateOpen(false)} onCreate={create} />
        </div>
    );
}

function CreateWorkspaceModal({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (name: string) => Promise<unknown> }) {
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    function close() {
        setName("");
        setError("");
        onClose();
    }

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!name.trim()) {
            setError("The workspace needs a name.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            await onCreate(name.trim());
            setSaving(false);
            close();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setSaving(false);
        }
    }

    return (
        <Modal
            open={open}
            onClose={close}
            title="Create workspace"
            dismissible={!saving}
            footer={
                <>
                    <button type="button" onClick={close} disabled={saving} className="btn-outline disabled:opacity-60">
                        Cancel
                    </button>
                    <button type="submit" form="create-workspace-form" disabled={saving} className="btn-primary disabled:opacity-60">
                        {saving ? "Creating…" : "Create workspace"}
                    </button>
                </>
            }
        >
            <form id="create-workspace-form" onSubmit={submit} noValidate className="flex flex-col gap-2">
                <label htmlFor="new-workspace-name" className="label">
                    Workspace name
                </label>
                <input
                    id="new-workspace-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    autoFocus
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "new-workspace-error" : "new-workspace-hint"}
                    className="input"
                />
                {error ? (
                    <p id="new-workspace-error" role="alert" className="text-sm font-medium text-danger">
                        {error}
                    </p>
                ) : (
                    <p id="new-workspace-hint" className="text-sm text-muted">
                        You will be its project manager. Invite your team from Settings.
                    </p>
                )}
            </form>
        </Modal>
    );
}
