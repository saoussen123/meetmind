import SectionHeading from "@/components/landing/SectionHeading";

type Feature = {
    title: string;
    text: string;
    points: [string, string, string];
    iconClassName: string;
    icon: React.ReactNode;
};

const features: Feature[] = [
    {
        title: "Live transcription",
        text: "Follow who says what during the meeting, not after it.",
        points: ["Real-time text", "Speaker labels", "Pause and resume"],
        iconClassName: "bg-accent-soft text-accent",
        icon: (
            <>
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </>
        ),
    },
    {
        title: "Human validation",
        text: "Nothing reaches Trello without your approval.",
        points: ["Edit every task", "Approve or reject", "Decisions kept in history"],
        iconClassName: "bg-status-done-bg text-status-done-text",
        icon: (
            <>
                <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z" />
                <path d="m9 12 2 2 4-4" />
            </>
        ),
    },
    {
        title: "Trello sync",
        text: "Your board stays up to date without copy-paste.",
        points: ["List, assignee, due date", "Link back to the meeting", "One click to open the card"],
        iconClassName: "bg-primary text-on-primary",
        icon: (
            <>
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
            </>
        ),
    },
];

export default function Features() {
    return (
        <section id="features" aria-labelledby="features-title" className="scroll-mt-[72px] bg-surface">
            <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 sm:py-24">
                <SectionHeading id="features-title" eyebrow="Features" title="Built for teams who meet a lot" />

                <ul className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {features.map((feature) => (
                        <li key={feature.title} className="card flex flex-col gap-3 p-7">
                            <span aria-hidden="true" className={`flex h-11 w-11 items-center justify-center rounded-btn ${feature.iconClassName}`}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    {feature.icon}
                                </svg>
                            </span>
                            <h3 className="mt-2 text-lg font-bold text-ink">{feature.title}</h3>
                            <p className="text-[15px] leading-relaxed text-muted">{feature.text}</p>

                            <ul className="mt-2 flex flex-col gap-2.5">
                                {feature.points.map((point) => (
                                    <li key={point} className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
                                        <span aria-hidden="true" className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-status-done-bg text-status-done-text">
                                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M5 12l5 5L20 7" />
                                            </svg>
                                        </span>
                                        {point}
                                    </li>
                                ))}
                            </ul>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
