"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Logo from "@/components/ui/Logo";
import { API_URL, apiPost, ApiError } from "@/lib/api";
import { saveSession } from "@/lib/auth";
import { nextFromUrl, rememberNextPath } from "@/lib/workspace";
import type { AuthResponse } from "@/types";

const GOOGLE_AUTH_URL = API_URL + "/auth/google";

// ?next=/invite/… read on the client (null during server rendering), without useSearchParams/Suspense
const noSubscribe = () => () => {};
const getServerNext = () => null;

export default function RegisterPage() {
    const router = useRouter();
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [acceptTerms, setAcceptTerms] = useState(false);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const next = useSyncExternalStore(noSubscribe, nextFromUrl, getServerNext);

    const rules = [
        { label: "8 characters", valid: password.length >= 8 },
        { label: "One number", valid: /\d/.test(password) },
        { label: "One uppercase letter", valid: /[A-Z]/.test(password) },
    ];

    async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();

        if (!email || !password) {
            setError("Please fill in the required fields.");
            return;
        }
        if (rules.some((rule) => !rule.valid)) {
            setError("The password does not meet the requirements.");
            return;
        }
        if (!acceptTerms) {
            setError("Please accept the terms of use.");
            return;
        }

        setError("");
        setIsSubmitting(true);

        try {
            const session = await apiPost<AuthResponse>("/auth/register", { firstName, lastName, email, password });
            saveSession(session);
            router.push(next ?? "/dashboard");
        } catch (err) {
            // Backend messages: "An account already exists with this email.", validation errors...
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setIsSubmitting(false);
        }
    }

    return (
        <div className="min-h-screen bg-surface">
            {/* ===== Header ===== */}
            <header className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-10">
                <Logo size="md" href="/" />
                <p className="text-[15px] text-muted">
                    Already have an account?{" "}
                    <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-bold">
                        Sign in
                    </Link>
                </p>
            </header>

            <main className="mx-auto flex w-full max-w-[560px] flex-col gap-8 px-5 py-14">
                <div className="flex flex-col gap-3">
                    <h1 className="text-[34px] leading-[44px] font-extrabold tracking-tight text-ink">
                        Create your workspace.
                        <br />
                        Never lose a decision again.
                    </h1>
                    <p className="text-base leading-relaxed text-muted">
                        Import your meetings, validate the tasks suggested by AI and track them in Trello.
                    </p>
                </div>

                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <label htmlFor="firstName" className="label">First name</label>
                            <input
                                id="firstName"
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                placeholder="First name"
                                className="input"
                            />
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="lastName" className="label">Last name</label>
                            <input
                                id="lastName"
                                value={lastName}
                                onChange={(e) => setLastName(e.target.value)}
                                placeholder="Last name"
                                className="input"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-2">
                        <label htmlFor="email" className="label">Email address *</label>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="input"
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <label htmlFor="password" className="label">Password *</label>
                        <div className="relative">
                            <input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="At least 8 characters"
                                className="input pr-12"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink"
                            >
                                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                                    <circle cx="12" cy="12" r="3" />
                                </svg>
                            </button>
                        </div>

                        <ul className="flex flex-wrap gap-2 pt-1">
                            {rules.map((rule) => (
                                <li
                                    key={rule.label}
                                    className={`inline-flex items-center gap-1.5 rounded-badge px-2.5 py-1 text-[13px] font-semibold ${
                                        rule.valid
                                            ? "bg-status-done-bg text-status-done-text"
                                            : "bg-status-imported-bg text-status-imported-text"
                                    }`}
                                >
                                    {rule.valid && (
                                        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M5 12l5 5L20 7" />
                                        </svg>
                                    )}
                                    {rule.label}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <label className="flex items-center gap-2.5 text-[15px] text-muted">
                        <input
                            type="checkbox"
                            checked={acceptTerms}
                            onChange={(e) => setAcceptTerms(e.target.checked)}
                            className="h-[18px] w-[18px] accent-accent"
                        />
                        <span>
                            I accept the{" "}
                            <Link href="#" className="underline">terms of use</Link> and the{" "}
                            <Link href="#" className="underline">privacy policy</Link>.
                        </span>
                    </label>

                    {error && (
                        <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                            {error}
                        </p>
                    )}

                    <button type="submit" disabled={isSubmitting} className="btn-primary w-full disabled:opacity-60">
                        {isSubmitting ? "Creating your account…" : "Create my account"}
                    </button>
                </form>

                <div className="flex items-center justify-center gap-4 border-t border-line pt-6">
                    <span className="text-[15px] text-muted">or sign up with</span>
                    <Link href={GOOGLE_AUTH_URL} onClick={() => rememberNextPath(next)} className="btn-outline">
                        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M3 12h18" />
                            <path d="M12 3a14 14 0 0 1 0 18" />
                            <path d="M12 3a14 14 0 0 0 0 18" />
                        </svg>
                        Google
                    </Link>
                </div>
            </main>
        </div>
    );
}
