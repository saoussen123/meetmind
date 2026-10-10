"use client";

import { useState } from "react";
import Link from "next/link";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();

        if (!email || !password) {
            setMessage("Veuillez remplir tous les champs.");
            return;
        }

        // Pas encore de backend : on affiche juste les données
        console.log({ email, password });
        setMessage(`Connexion simulée pour ${email}`);
    }

    return (
        <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
                {/* Logo / titre */}
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold text-slate-900">MeetMind</h1>
                    <p className="mt-2 text-slate-500">Connectez-vous à votre espace</p>
                </div>

                {/* Formulaire */}
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
                            Email
                        </label>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="vous@exemple.com"
                            className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                    </div>

                    <div>
                        <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
                            Mot de passe
                        </label>
                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                    </div>

                    <button
                        type="submit"
                        className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white hover:bg-blue-700 transition"
                    >
                        Se connecter
                    </button>
                </form>

                {/* Message de test */}
                {message && (
                    <p className="mt-4 rounded-lg bg-blue-50 px-4 py-2 text-sm text-blue-700">{message}</p>
                )}

                <p className="mt-6 text-center text-sm text-slate-500">
                    Pas encore de compte ?{" "}
                    <Link href="/register" className="font-medium text-blue-600 hover:underline">
                        Créer un compte
                    </Link>
                </p>
            </div>
        </main>
    );
}