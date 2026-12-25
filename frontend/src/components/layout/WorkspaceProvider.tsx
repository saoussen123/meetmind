"use client";

import { createContext, Fragment, Suspense, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Logo from "@/components/ui/Logo";
import { ApiError, createWorkspace, getWorkspaces } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { getActiveWorkspaceId, setActiveWorkspaceId, takeWelcomeWorkspaceId } from "@/lib/workspace";
import type { Workspace, WorkspaceRole } from "@/types";

type WorkspaceContextValue = {
    workspaces: Workspace[];
    active: Workspace;
    role: WorkspaceRole;
    isManager: boolean;
    // Bumped on every switch: WorkspaceScope remounts the page with it, so all its data is fetched again
    version: number;
    // True while leaving a meeting page after a switch (the meeting belongs to the previous workspace)
    redirecting: boolean;
    // Makes another of my workspaces active (cookie + state), reloads the page data, shows "Switched to …"
    switchTo: (id: string) => void;
    // Re-reads my workspaces (after a rename, a role change, leaving…)
    refresh: () => Promise<void>;
    // Creates a workspace (I am its project manager) and switches to it
    create: (name: string) => Promise<Workspace>;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

// The active workspace and my role in it, loaded once by WorkspaceProvider
export function useWorkspace(): WorkspaceContextValue {
    const value = useContext(WorkspaceContext);
    if (!value) throw new Error("useWorkspace must be used inside <WorkspaceProvider>");
    return value;
}

type State =
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; workspaces: Workspace[]; activeId: string | null; version: number; redirecting: boolean };

// /meetings/<id> and /meetings/<id>/review show one meeting, which exists in one workspace only
// (/meetings/new is not a meeting page)
function isMeetingPage(pathname: string): boolean {
    return /^\/meetings\/(?!new(\/|$))[^/]+/.test(pathname);
}

// The cookie's workspace when I am still one of its members, else my first one (the cookie is updated)
function pickActive(workspaces: Workspace[]): string | null {
    const saved = getActiveWorkspaceId();
    const active = workspaces.find((w) => w.id === saved) ?? workspaces[0] ?? null;
    if (active && active.id !== saved) setActiveWorkspaceId(active.id);
    return active?.id ?? null;
}

// Inside AuthGuard: the pages render only once the active workspace is known, so their first API call
// already sends X-Workspace-Id. WorkspaceScope remounts them when the workspace changes, so they reload.
export default function WorkspaceProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [state, setState] = useState<State>({ status: "loading" });
    const [toast, setToast] = useState("");

    const load = useCallback(async () => {
        try {
            const workspaces = await getWorkspaces();
            // Just joined with an invite (only one of my workspaces can match)
            const welcomeId = takeWelcomeWorkspaceId();
            const joined = workspaces.find((w) => w.id === welcomeId);
            if (joined) setToast(`Welcome to ${joined.name} — you joined as ${ROLE_LABELS[joined.role]}`);
            setState((current) => ({
                status: "ready",
                workspaces,
                activeId: pickActive(workspaces),
                version: current.status === "ready" ? current.version : 0,
                redirecting: false,
            }));
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                clearSession();
                router.replace("/login");
                return;
            }
            setState({ status: "error", message: error instanceof ApiError ? error.message : "Something went wrong. Please try again." });
        }
    }, [router]);

    useEffect(() => {
        // Deferred: the first render shows "Loading…", the state changes once the request answers
        const timer = setTimeout(() => void load(), 0);
        return () => clearTimeout(timer);
    }, [load]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(""), 3000);
        return () => clearTimeout(timer);
    }, [toast]);

    // The one place a workspace becomes active: cookie (sent as X-Workspace-Id by lib/api), state, new version
    const activate = useCallback(
        (workspace: Workspace, workspaces?: Workspace[]) => {
            setActiveWorkspaceId(workspace.id);
            // A meeting page would be a 404 in the new workspace: go to the list, without rendering it meanwhile
            const leaveMeeting = isMeetingPage(window.location.pathname);
            setState((current) =>
                current.status === "ready" || workspaces
                    ? {
                          status: "ready",
                          workspaces: workspaces ?? (current.status === "ready" ? current.workspaces : []),
                          activeId: workspace.id,
                          version: (current.status === "ready" ? current.version : 0) + 1,
                          redirecting: leaveMeeting,
                      }
                    : current,
            );
            if (leaveMeeting) router.push("/meetings");
            setToast(`Switched to ${workspace.name}`);
        },
        [router],
    );

    const switchTo = useCallback(
        (id: string) => {
            if (state.status !== "ready") return;
            const workspace = state.workspaces.find((w) => w.id === id);
            if (workspace && workspace.id !== state.activeId) activate(workspace);
        },
        [state, activate],
    );

    const create = useCallback(
        async (name: string) => {
            const workspace = await createWorkspace(name);
            activate(workspace, [...(state.status === "ready" ? state.workspaces : []), workspace]);
            return workspace;
        },
        [state, activate],
    );

    // Called once the URL left the meeting page
    const onPathname = useCallback((pathname: string) => {
        if (isMeetingPage(pathname)) return;
        setState((current) => (current.status === "ready" && current.redirecting ? { ...current, redirecting: false } : current));
    }, []);

    if (state.status !== "ready") {
        return (
            <div className="flex min-h-screen items-center justify-center bg-canvas">
                <p role="status" className="text-[15px] text-muted">
                    {state.status === "error" ? state.message : "Loading…"}
                </p>
            </div>
        );
    }

    const active = state.workspaces.find((w) => w.id === state.activeId);
    if (!active) {
        return <FirstWorkspace onCreate={create} />;
    }

    const value: WorkspaceContextValue = {
        workspaces: state.workspaces,
        active,
        role: active.role,
        isManager: active.role === "manager",
        version: state.version,
        redirecting: state.redirecting,
        switchTo,
        refresh: load,
        create,
    };

    return (
        <WorkspaceContext.Provider value={value}>
            {children}
            {/* usePathname needs a Suspense boundary (Next 16) */}
            <Suspense fallback={null}>
                <PathnameWatcher onChange={onPathname} />
            </Suspense>
            <p
                role="status"
                className={
                    toast
                        ? "card fixed right-5 bottom-5 z-50 flex items-center gap-2 px-4 py-3 text-sm font-semibold text-ink shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                        : "sr-only"
                }
            >
                {toast && (
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-status-done-dot">
                        <path d="M20 6 9 17l-5-5" />
                    </svg>
                )}
                {toast}
            </p>
        </WorkspaceContext.Provider>
    );
}

function PathnameWatcher({ onChange }: { onChange: (pathname: string) => void }) {
    const pathname = usePathname();
    useEffect(() => onChange(pathname), [pathname, onChange]);
    return null;
}

// Wraps the page content: remounted on every switch (key = workspace + version), so every page
// (dashboard, meetings, a meeting, tasks, review, settings) fetches its data again with the new X-Workspace-Id
export function WorkspaceScope({ children }: { children: React.ReactNode }) {
    const { active, version, redirecting } = useWorkspace();
    if (redirecting) {
        return (
            <p role="status" className="py-10 text-center text-[15px] text-muted">
                Opening {active.name}…
            </p>
        );
    }
    return <Fragment key={`${active.id}:${version}`}>{children}</Fragment>;
}

// No workspace at all (e.g. after leaving the last one): create one to continue
function FirstWorkspace({ onCreate }: { onCreate: (name: string) => Promise<Workspace> }) {
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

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
        } catch (err) {
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setSaving(false);
        }
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
            <form onSubmit={submit} className="card flex w-full max-w-[440px] flex-col gap-5 p-7" noValidate>
                <Logo size="sm" />
                <div className="flex flex-col gap-1">
                    <h1 className="text-[22px] font-bold text-ink">You&apos;re not in any workspace yet</h1>
                    <p className="text-[15px] text-muted">Create one to get started, or open an invite link from your team.</p>
                </div>
                <div className="flex flex-col gap-2">
                    <label htmlFor="first-workspace-name" className="label">
                        Workspace name
                    </label>
                    <input
                        id="first-workspace-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={60}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "first-workspace-error" : undefined}
                        className="input"
                    />
                    {error && (
                        <p id="first-workspace-error" role="alert" className="text-sm font-medium text-danger">
                            {error}
                        </p>
                    )}
                </div>
                <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
                    {saving ? "Creating…" : "Create a workspace"}
                </button>
            </form>
        </div>
    );
}
