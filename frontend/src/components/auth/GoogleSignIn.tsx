"use client";

import { useEffect, useState } from "react";
import { getAuthProviders, googleSignInUrl } from "@/lib/api";

// Asked once per page load: is Google sign-in configured on the backend?
let googleEnabled: Promise<boolean> | null = null;
function isGoogleEnabled(): Promise<boolean> {
    googleEnabled ??= getAuthProviders()
        .then((providers) => providers.google)
        .catch(() => false);
    return googleEnabled;
}

// Official Google "G" (Google sign-in branding guidelines): its brand colors are part of the logo
function GoogleLogo() {
    return (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
    );
}

type GoogleSignInProps = {
    // ?next= of the page (/invite/<token>): the invite is kept through Google's redirect
    next: string | null;
    // Same height as the page's main button: "lg" on /login (h-14), "md" elsewhere (46px)
    size?: "md" | "lg";
};

// "or" divider + "Continue with Google". Shown only when Google sign-in is configured,
// so there is never a button that can only fail.
export default function GoogleSignIn({ next, size = "md" }: GoogleSignInProps) {
    const [enabled, setEnabled] = useState(false);

    useEffect(() => {
        let cancelled = false;
        isGoogleEnabled().then((value) => {
            if (!cancelled) setEnabled(value);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    if (!enabled) return null;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 text-sm text-muted">
                <span aria-hidden="true" className="h-px flex-1 bg-line" />
                or
                <span aria-hidden="true" className="h-px flex-1 bg-line" />
            </div>
            {/* A full page navigation: the backend redirects to Google */}
            <a
                href={googleSignInUrl(next)}
                className={`inline-flex w-full items-center justify-center gap-3 rounded-btn border border-line bg-surface px-5 font-semibold text-ink transition hover:bg-subtle ${
                    size === "lg" ? "h-14 text-[17px]" : "h-[46px] text-[15px]"
                }`}
            >
                <GoogleLogo />
                Continue with Google
            </a>
        </div>
    );
}
