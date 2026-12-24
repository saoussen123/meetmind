"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getMe } from "@/lib/api";
import { saveSession } from "@/lib/auth";
import { enterJoinedWorkspace, safeNextPath } from "@/lib/workspace";

// The backend redirects here after Google sign-in with ?token=<jwt>, and &next=/invite/<token> when
// the sign-in started on an invite page, or &joined=<workspace id> when it created an account that
// joined the invited workspace (GET /auth/google/callback)
function CallbackHandler() {
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        const token = searchParams.get("token");
        if (!token) {
            router.replace("/login?error=google_failed");
            return;
        }

        // saveSession needs the user too: load it with the new token first
        getMe(token)
            .then((user) => {
                saveSession({ accessToken: token, user });
                const joined = searchParams.get("joined");
                if (joined) {
                    enterJoinedWorkspace(joined);
                    router.replace("/dashboard");
                    return;
                }
                // Back to the invite page when the sign-in started there
                router.replace(safeNextPath(searchParams.get("next")) ?? "/dashboard");
            })
            .catch(() => router.replace("/login?error=google_failed"));
    }, [router, searchParams]);

    return null;
}

export default function AuthCallbackPage() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-canvas">
            <p className="text-[17px] text-muted">Signing you in…</p>
            <Suspense fallback={null}>
                <CallbackHandler />
            </Suspense>
        </div>
    );
}
