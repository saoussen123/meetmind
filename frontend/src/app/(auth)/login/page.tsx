"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "@/components/ui/Logo";
import LoginIllustration from "@/components/auth/LoginIllustration";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const GOOGLE_AUTH_URL = API_URL + "/auth/google";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");

    function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();

        if (!email || !password) {
            setError("Veuillez remplir tous les champs.");
            return;
        }

        setError("");
        // TODO (T-10) : appeler POST /auth/login puis rediriger vers /dashboard
        console.log({ email, password });
    }

    return (
        <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-login-bg px-5 py-12">
            {/* Formes décoratives du fond */}
            <div aria-hidden="true" className="absolute -left-40 top-32 h-[620px] w-[620px] rotate-[38deg] bg-black/[0.03]" />
            <div aria-hidden="true" className="absolute -right-52 -top-56 h-[560px] w-[560px] rotate-[22deg] bg-black/[0.025]" />

            <main className="relative flex w-full max-w-[1110px] flex-wrap rounded bg-surface shadow-[0_2px_30px_rgba(0,0,0,0.06)]">
                {/* ===== Colonne gauche : formulaire ===== */}
                <section className="flex flex-[1_1_420px] flex-col gap-8 p-10 sm:p-16">
                    <Logo size="md" />

                    <div className="flex flex-col gap-1.5">
                        <h1 className="text-[32px] leading-10 font-semibold text-ink">Se connecter</h1>
                        <p className="text-[19px] text-muted">pour accéder à MeetMind</p>
                    </div>

                    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-7">
                        <div className="flex flex-col gap-3.5">
                            <label htmlFor="email" className="sr-only">
                                Adresse e-mail
                            </label>
                            <input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="Adresse e-mail"
                                className="h-14 rounded-sm border border-line-strong bg-subtle px-4 text-lg text-ink placeholder:text-muted focus:border-sky focus:ring-[3px] focus:ring-sky-soft focus:outline-none"
                            />

                            <label htmlFor="password" className="sr-only">
                                Mot de passe
                            </label>
                            <input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Mot de passe"
                                className="h-14 rounded-sm border border-line-strong bg-subtle px-4 text-lg text-ink placeholder:text-muted focus:border-sky focus:ring-[3px] focus:ring-sky-soft focus:outline-none"
                            />

                            <Link href="#" className="self-end text-[15px] font-semibold text-sky-dark hover:underline">
                                Mot de passe oublié ?
                            </Link>
                        </div>

                        {error && (
                            <p role="alert" className="rounded-btn bg-status-error-bg px-4 py-2.5 text-sm font-medium text-status-error-text">
                                {error}
                            </p>
                        )}

                        <button type="submit" className="btn-sky w-full">
                            Se connecter
                        </button>
                    </form>

                    <div className="flex flex-col gap-3.5">
                        <span className="text-lg font-semibold text-ink">Se connecter à l&apos;aide de</span>
                        <Link
                            href={GOOGLE_AUTH_URL}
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
                        Vous n&apos;avez pas de compte MeetMind ?{" "}
                        <Link href="/register" className="font-bold text-sky-dark hover:underline">
                            S&apos;inscrire maintenant
                        </Link>
                    </p>
                </section>

                {/* ===== Colonne droite : illustration ===== */}
                <aside className="my-10 flex flex-[1_1_420px] flex-col items-center justify-center gap-6 border-l border-black/5 px-14 py-6 text-center">
                    <LoginIllustration />

                    <div className="flex max-w-[380px] flex-col gap-3">
                        <h2 className="text-[22px] leading-[30px] font-bold text-ink">
                            Vos réunions, transformées en tâches suivies
                        </h2>
                        <p className="text-[17px] leading-relaxed text-muted">
                            Importez l&apos;enregistrement, validez les tâches proposées par l&apos;IA et retrouvez-les directement dans Trello.
                        </p>
                    </div>

                    <Link href="#" className="rounded-full bg-sky-soft px-6 py-3 text-[17px] font-bold text-sky-dark hover:bg-sky hover:text-white">
                        En savoir plus
                    </Link>

                    <div aria-hidden="true" className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky/30" />
                        <span className="h-1.5 w-1.5 rounded-full bg-sky" />
                        <span className="h-1.5 w-[30px] rounded-full bg-sky/30" />
                    </div>
                </aside>
            </main>

            <footer className="relative text-[15px] text-muted">© 2026 MeetMind · TEK-UP · Projet de développement</footer>
        </div>
    );
}