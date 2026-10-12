import SectionHeading from "@/components/landing/SectionHeading";

type Step = {
    number: string;
    title: string;
    text: string;
    iconClassName: string;
    icon: React.ReactNode;
};

const steps: Step[] = [
    {
        number: "01",
        title: "Start recording",
        text: "Click Record when the meeting starts. Pause or stop at any time.",
        iconClassName: "bg-status-error-bg text-status-error-text",
        icon: (
            <>
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3.5" fill="currentColor" />
            </>
        ),
    },
    {
        number: "02",
        title: "Live transcription",
        text: "The text appears in real time, speaker by speaker, while people talk.",
        iconClassName: "bg-violet-soft text-violet",
        icon: <path d="M5 7h14M5 12h10M5 17h12" />,
    },
    {
        number: "03",
        title: "Review and approve",
        text: "AI proposes decisions and tasks. You edit, approve or reject each one.",
        iconClassName: "bg-status-review-bg text-status-review-dot",
        icon: (
            <>
                <path d="M20 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7" />
                <path d="m8 12 3 3 9-9" />
            </>
        ),
    },
    {
        number: "04",
        title: "Sent to Trello",
        text: "Approved tasks become Trello cards with list, assignee and due date.",
        iconClassName: "bg-sky-soft text-sky-dark",
        icon: (
            <>
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <path d="M8 7v8M16 7v4" />
            </>
        ),
    },
];

export default function HowItWorks() {
    return (
        <section id="how-it-works" aria-labelledby="how-it-works-title" className="scroll-mt-[72px] bg-canvas">
            <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 sm:py-24">
                <SectionHeading
                    id="how-it-works-title"
                    eyebrow="How it works"
                    title="From conversation to Trello in four steps"
                    subtitle="No upload, no note-taking. Hit record and let MeetMind follow the meeting with you."
                />

                <ol className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {steps.map((step) => (
                        <li key={step.number} className="card relative flex flex-col gap-3 p-6">
                            <span className="absolute top-5 right-5 font-mono text-[13px] text-muted">{step.number}</span>
                            <span aria-hidden="true" className={`flex h-11 w-11 items-center justify-center rounded-btn ${step.iconClassName}`}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    {step.icon}
                                </svg>
                            </span>
                            <h3 className="mt-2 text-lg font-bold text-ink">{step.title}</h3>
                            <p className="text-[15px] leading-relaxed text-muted">{step.text}</p>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}
