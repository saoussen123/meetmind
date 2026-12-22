"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getProfile } from "@/lib/api";
import { clearSession, getToken, updateStoredUser } from "@/lib/auth";
import type { User } from "@/types";

type GuardState = { status: "checking" } | { status: "ready"; user: User } | { status: "error"; message: string };

const CurrentUserContext = createContext<User | null>(null);
const UpdateCurrentUserContext = createContext<((user: User) => void) | null>(null);

// The logged-in user (with their job title), loaded once by AuthGuard with GET /users/me
export function useCurrentUser(): User {
    const user = useContext(CurrentUserContext);
    if (!user) {
        throw new Error("useCurrentUser must be used inside <AuthGuard>");
    }
    return user;
}

// Replaces the logged-in user after a profile change: the header, the members list… follow without a reload
export function useUpdateCurrentUser(): (user: User) => void {
    const update = useContext(UpdateCurrentUserContext);
    if (!update) {
        throw new Error("useUpdateCurrentUser must be used inside <AuthGuard>");
    }
    return update;
}

// Protects every page of the (app) group: no token or an expired one → /login
export default function AuthGuard({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [state, setState] = useState<GuardState>({ status: "checking" });

    const updateUser = useCallback((user: User) => {
        const next: User = { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, jobTitle: user.jobTitle ?? null };
        updateStoredUser({ id: next.id, email: next.email, firstName: next.firstName, lastName: next.lastName });
        setState((current) => (current.status === "ready" ? { status: "ready", user: next } : current));
    }, []);

    useEffect(() => {
        const token = getToken();
        if (!token) {
            router.replace("/login");
            return;
        }

        let cancelled = false;
        // The profile (GET /users/me): the user plus their job title, shown in the header
        getProfile()
            .then((profile) => {
                const user: User = { id: profile.id, email: profile.email, firstName: profile.firstName, lastName: profile.lastName, jobTitle: profile.jobTitle };
                if (!cancelled) setState({ status: "ready", user });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    clearSession();
                    router.replace("/login");
                } else {
                    setState({
                        status: "error",
                        message: error instanceof ApiError ? error.message : "Something went wrong. Please try again.",
                    });
                }
            });

        return () => {
            cancelled = true;
        };
    }, [router]);

    if (state.status !== "ready") {
        return (
            <div className="flex min-h-screen items-center justify-center bg-canvas">
                <p role="status" className="text-[15px] text-muted">
                    {state.status === "error" ? state.message : "Loading…"}
                </p>
            </div>
        );
    }

    return (
        <UpdateCurrentUserContext.Provider value={updateUser}>
            <CurrentUserContext.Provider value={state.user}>{children}</CurrentUserContext.Provider>
        </UpdateCurrentUserContext.Provider>
    );
}
