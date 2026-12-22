import Link from "next/link";
import styles from "@/components/landing/Hero.module.css";

export default function Hero() {
    return (
        <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-surface">
            {/* Background: dot grid fading toward the edges + soft glow behind the title */}
            <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${styles.dotGrid}`} />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[150px] left-1/2 -z-10 h-[240px] w-[600px] max-w-[90vw] -translate-x-1/2 rounded-full bg-primary opacity-45 blur-[100px]"
            />

            <div className="mx-auto flex max-w-[1200px] flex-col items-center px-4 pt-20 pb-24 text-center sm:px-6 sm:pt-24 sm:pb-28">
                <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3.5 py-1.5 text-[13px] font-semibold text-accent">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
                    Live transcription · Trello sync
                </p>

                <h1
                    id="hero-title"
                    className="mt-7 text-[40px] leading-[1.08] font-extrabold tracking-tight sm:text-[56px] lg:text-[68px]"
                >
                    <span className="block text-ink">Record your meeting.</span>
                    <span className="block text-accent">Get your Trello tasks.</span>
                </h1>

                <p className="mt-7 max-w-[640px] text-[17px] leading-relaxed text-muted sm:text-lg">
                    MeetMind transcribes your meeting live, extracts decisions and tasks, and sends them to Trello once you
                    approve them.
                </p>

                <div className="mt-9 flex flex-wrap justify-center gap-3">
                    <Link href="/register" className="btn-primary h-12 px-6">
                        Get started
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                        </svg>
                    </Link>
                    <Link href="/login" className="btn-outline h-12 px-6">
                        Sign in
                    </Link>
                </div>

                <p className="mt-5 text-[13px] text-muted">Free account · Sign in with email or Google</p>
            </div>
        </section>
    );
}
