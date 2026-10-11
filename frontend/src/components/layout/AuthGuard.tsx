"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getMe } from "@/lib/api";
import { clearSession, getToken } from "@/lib/auth";
import type { User } from "@/types";

type GuardState = { status: "checking" } | { status: "ready"; user: User } | { status: "error"; message: string };

const CurrentUserContext = createContext<User | null>(null);

// The logged-in user, loaded once by AuthGuard with GET /auth/me
export function useCurrentUser(): User {
    const user = useContext(CurrentUserContext);
    if (!user) {
        throw new Error("useCurrentUser must be used inside <AuthGuard>");
    }
    return user;
}

// Protects every page of the (app) group: no token or an expired one → /login
export default function AuthGuard({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [state, setState] = useState<GuardState>({ status: "checking" });

    useEffect(() => {
        const token = getToken();
        if (!token) {
            router.replace("/login");
            return;
        }

        let cancelled = false;
        getMe(token)
            .then((user) => {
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

    return <CurrentUserContext.Provider value={state.user}>{children}</CurrentUserContext.Provider>;
}
