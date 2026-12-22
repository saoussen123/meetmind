"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Logo from "@/components/ui/Logo";
import LoginIllustration from "@/components/auth/LoginIllustration";
import { API_URL, ApiError, login } from "@/lib/api";
import { saveSession } from "@/lib/auth";
import { nextFromUrl, rememberNextPath } from "@/lib/workspace";

const GOOGLE_AUTH_URL = API_URL + "/auth/google";

// Errors sent back by the backend Google SSO redirect (?error=...)
const GOOGLE_ERRORS: Record<string, string> = {
    google_failed: "Google sign-in failed. Please try again.",
    google_disabled: "Google sign-in is not configured yet.",
};

// Reads ?error= from the URL on the client ("" during server rendering), without useSearchParams/Suspense
const noSubscribe = () => () => {};
const getGoogleError = () => GOOGLE_ERRORS[new URLSearchParams(window.location.search).get("error") ?? ""] ?? "";
const getServerGoogleError = () => "";
const getServerNext = () => null;

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const googleError = useSyncExternalStore(noSubscribe, getGoogleError, getServerGoogleError);
    // ?next=/invite/… : where to go once signed in (the register link keeps it)
    const next = useSyncExternalStore(noSubscribe, nextFromUrl, getServerNext);
    // The Google error stays visible until the user submits the form
    const displayedError = submitted ? error : error || googleError;

    async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();
        setSubmitted(true);

        if (!email || !password) {
            setError("Please fill in all fields.");
            return;
        }

        setError("");
        setIsSubmitting(true);

        try {
            const session = await login(email, password);
            saveSession(session);
            router.push(next ?? "/dashboard");
        } catch (err) {
            // Backend messages: "Invalid email or password", "This account uses Google sign-in"...
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setIsSubmitting(false);
        }
    }

    return (
        <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-login-bg px-5 py-12">
            {/* Decorative background shapes */}
            <div aria-hidden="true" className="absolute -left-40 top-32 h-[620px] w-[620px] rotate-[38deg] bg-black/[0.03]" />
            <div aria-hidden="true" className="absolute -right-52 -top-56 h-[560px] w-[560px] rotate-[22deg] bg-black/[0.025]" />

            <main className="relative flex w-full max-w-[1110px] flex-wrap rounded bg-surface shadow-[0_2px_30px_rgba(0,0,0,0.06)]">
                {/* ===== Left column: form ===== */}
                <section className="flex flex-[1_1_420px] flex-col gap-8 p-10 sm:p-16">
                    <Logo size="md" href="/" />

                    <div className="flex flex-col gap-1.5">
                        <h1 className="text-[32px] leading-10 font-semibold text-ink">Sign in</h1>
                        <p className="text-[19px] text-muted">to continue to MeetMind</p>
                    </div>

                    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-7">
                        <div className="flex flex-col gap-3.5">
                            <label htmlFor="email" className="sr-only">
                                Email address
                            </label>
                            <input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="Email address"
                                className="h-14 rounded-sm border border-line-strong bg-subtle px-4 text-lg text-ink placeholder:text-muted focus:border-accent focus:ring-[3px] focus:ring-accent-soft focus:outline-none"
                            />

                            <label htmlFor="password" className="sr-only">
                                Password
                            </label>
                            <input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Password"
                                className="h-14 rounded-sm border border-line-strong bg-subtle px-4 text-lg text-ink placeholder:text-muted focus:border-accent focus:ring-[3px] focus:ring-accent-soft focus:outline-none"
                            />

                            <Link href="#" className="self-end text-[15px] font-semibold text-accent hover:text-accent-hover hover:underline">
                                Forgot password?
                            </Link>
                        </div>

                        {displayedError && (
                            <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                                {displayedError}
                            </p>
                        )}

                        <button type="submit" disabled={isSubmitting} className="btn-primary h-14 w-full text-[19px] disabled:opacity-60">
                            {isSubmitting ? "Signing in…" : "Sign in"}
                        </button>
                    </form>

                    <div className="flex flex-col gap-3.5">
                        <span className="text-lg font-semibold text-ink">Or sign in with</span>
                        <Link
                            href={GOOGLE_AUTH_URL}
                            onClick={() => rememberNextPath(next)}
                            className="inline-flex h-[52px] w-fit items-center gap-2.5 rounded bg-login-bg px-[18px] font-bold text-ink hover:bg-line"
                        >
                            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="9" />
                                <path d="M3 12h18" />
                                <path d="M12 3a14 14 0 0 1 0 18" />
                                <path d="M12 3a14 14 0 0 0 0 18" />
                            </svg>
                            Google
                        </Link>
                    </div>

                    <p className="text-[17px] text-muted">
                        Don&apos;t have a MeetMind account?{" "}
                        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-bold text-accent hover:text-accent-hover hover:underline">
                            Sign up now
                        </Link>
                    </p>
                </section>

                {/* ===== Right column: illustration ===== */}
                <aside className="my-10 flex flex-[1_1_420px] flex-col items-center justify-center gap-6 border-l border-black/5 px-14 py-6 text-center">
                    <LoginIllustration />

                    <div className="flex max-w-[380px] flex-col gap-3">
                        <h2 className="text-[22px] leading-[30px] font-bold text-ink">
                            Your meetings, turned into tracked tasks
                        </h2>
                        <p className="text-[17px] leading-relaxed text-muted">
                            Record your meeting, approve the tasks suggested by AI, and find them right in Trello.
                        </p>
                    </div>

                    <Link href="#" className="rounded-full bg-accent-soft px-6 py-3 text-[17px] font-bold text-accent hover:bg-sidebar-active hover:text-accent-hover">
                        Learn more
                    </Link>

                    <div aria-hidden="true" className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent/30" />
                        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                        <span className="h-1.5 w-[30px] rounded-full bg-accent/30" />
                    </div>
                </aside>
            </main>

            <footer className="relative text-[15px] text-muted">© 2026 MeetMind · TEK-UP · Development project</footer>
        </div>
    );
}