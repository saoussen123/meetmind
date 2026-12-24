"use client";

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Logo from "@/components/ui/Logo";
import RoleBadge from "@/components/ui/RoleBadge";
import { acceptInvite, ApiError, getInvite } from "@/lib/api";
import { clearSession, getToken, getUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { enterJoinedWorkspace, setActiveWorkspaceId } from "@/lib/workspace";
import type { InviteInfo } from "@/types";

type LoadState = { status: "loading" } | { status: "not_found" } | { status: "error"; message: string } | { status: "ready"; invite: InviteInfo };

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

// The session lives in localStorage: read on the client (null during server rendering)
const noSubscribe = () => () => {};
const getServerToken = () => null;

function messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

// /invite/<token>: "<inviter> invited you to join <workspace> as <role>" → Accept.
// Not signed in: sign in or create an account, then come back here (?next=) and accept.
export default function InvitePage() {
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-canvas px-4 py-12">
            <Logo size="md" href="/" />
            {/* useParams needs a Suspense boundary (Next 16) */}
            <Suspense fallback={<Card>{loadingText}</Card>}>
                <InviteContent />
            </Suspense>
        </div>
    );
}

const loadingText = (
    <p role="status" className="text-center text-[15px] text-muted">
        Loading the invite…
    </p>
);

function Card({ children }: { children: React.ReactNode }) {
    return <main className="card flex w-full max-w-[480px] flex-col gap-5 p-7 sm:p-8">{children}</main>;
}

function InviteContent() {
    const router = useRouter();
    const { token } = useParams<{ token: string }>();
    const sessionToken = useSyncExternalStore(noSubscribe, getToken, getServerToken);
    const [signedOut, setSignedOut] = useState(false);
    const signedIn = Boolean(sessionToken) && !signedOut;
    const user = useMemo(() => (sessionToken ? getUser() : null), [sessionToken]);
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [accepting, setAccepting] = useState(false);
    const [acceptError, setAcceptError] = useState("");

    useEffect(() => {
        let cancelled = false;
        getInvite(token)
            .then((invite) => {
                if (!cancelled) setState({ status: "ready", invite });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 404) setState({ status: "not_found" });
                else setState({ status: "error", message: messageOf(error) });
            });
        return () => {
            cancelled = true;
        };
    }, [token]);

    async function accept() {
        setAccepting(true);
        setAcceptError("");
        try {
            const joined = await acceptInvite(token);
            // Opens the workspace just joined
            if (joined.alreadyMember) setActiveWorkspaceId(joined.workspaceId);
            else enterJoinedWorkspace(joined.workspaceId);
            router.replace("/dashboard");
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                // Expired session: sign in again, then come back
                clearSession();
                setSignedOut(true);
            } else if (error instanceof ApiError && (error.status === 409 || error.status === 410)) {
                // Used or expired meanwhile: show that state
                setState((current) =>
                    current.status === "ready" ? { status: "ready", invite: { ...current.invite, status: error.status === 410 ? "expired" : "used" } } : current,
                );
            } else {
                // e.g. 403: the invite was sent to another email address
                setAcceptError(messageOf(error));
            }
            setAccepting(false);
        }
    }

    if (state.status === "loading") return <Card>{loadingText}</Card>;

    if (state.status === "not_found") {
        return (
            <Card>
                <h1 className="text-[22px] font-bold text-ink">Invite not found</h1>
                <p className="text-[15px] text-muted">This invite link is not valid. Check that you copied the whole link, or ask for a new one.</p>
                <Link href={signedIn ? "/dashboard" : "/login"} className="btn-outline w-fit">
                    {signedIn ? "Go to my dashboard" : "Sign in"}
                </Link>
            </Card>
        );
    }

    if (state.status === "error") {
        return (
            <Card>
                <p role="alert" className="text-[15px] font-medium text-danger">
                    {state.message}
                </p>
            </Card>
        );
    }

    const { invite } = state;
    const next = encodeURIComponent(`/invite/${token}`);

    if (invite.status !== "valid") {
        const expired = invite.status === "expired";
        return (
            <Card>
                <h1 className="text-[22px] font-bold text-ink">{expired ? "This invite has expired" : "This invite was already used"}</h1>
                <p className="text-[15px] text-muted">
                    {expired
                        ? `The invite to join ${invite.workspaceName} expired on ${dayFormat.format(new Date(invite.expiresAt))}.`
                        : `The invite to join ${invite.workspaceName} works only once and was already accepted.`}{" "}
                    Ask {invite.inviterName} for a new link.
                </p>
                <Link href={signedIn ? "/dashboard" : "/login"} className="btn-outline w-fit">
                    {signedIn ? "Go to my dashboard" : "Sign in"}
                </Link>
            </Card>
        );
    }

    return (
        <Card>
            <div className="flex flex-col gap-3">
                <h1 className="text-[22px] leading-snug font-bold text-ink">
                    {invite.inviterName} invited you to join <span className="text-accent">{invite.workspaceName}</span> as {ROLE_LABELS[invite.role]}
                </h1>
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    Your role <RoleBadge role={invite.role} /> · valid until {dayFormat.format(new Date(invite.expiresAt))}
                </p>
            </div>

            {signedIn ? (
                <div className="flex flex-col gap-3">
                    {user && (
                        <p className="text-sm text-muted">
                            Signed in as <span className="font-bold text-ink">{user.email}</span>
                        </p>
                    )}
                    <button type="button" onClick={() => void accept()} disabled={accepting} className="btn-primary disabled:opacity-60">
                        {accepting ? "Joining…" : "Accept invite"}
                    </button>
                    {acceptError && (
                        <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                            {acceptError}
                        </p>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            clearSession();
                            setSignedOut(true);
                        }}
                        className="w-fit text-sm font-semibold text-accent hover:text-accent-hover hover:underline"
                    >
                        Not you? Use another account
                    </button>
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    <p className="text-[15px] text-muted">Sign in or create an account to accept. You will come back here.</p>
                    <div className="flex flex-wrap gap-3">
                        <Link href={`/login?next=${next}`} className="btn-primary">
                            Sign in
                        </Link>
                        <Link href={`/register?next=${next}`} className="btn-outline">
                            Create an account
                        </Link>
                    </div>
                </div>
            )}
        </Card>
    );
}
