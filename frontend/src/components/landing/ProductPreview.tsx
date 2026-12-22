import SpeakerAvatar from "@/components/landing/SpeakerAvatar";
import styles from "@/components/landing/ProductPreview.module.css";

const transcript = [
    { speaker: "a", text: "Let's finish the meetings API before Friday.", className: styles.line1 },
    { speaker: "b", text: "I'll take care of the Trello integration.", className: styles.line2 },
    { speaker: "a", text: "OK, and the demo is on Monday at 10.", className: styles.line3 },
    { speaker: "b", text: "I'll prepare the demo script.", className: styles.line4 },
] as const;

const tasks = [
    { owner: "a", title: "Finish meetings API", due: "Due Fri", className: styles.card1 },
    { owner: "b", title: "Trello integration", due: "Due Fri", className: styles.card2 },
    { owner: "b", title: "Prepare demo script", due: "Due Mon 10:00", className: styles.card3 },
] as const;

const badgeBase = "inline-flex items-center rounded-badge px-2 py-0.5 text-xs font-semibold whitespace-nowrap";

// Animated, decorative mock of the product: live transcript -> extracted tasks
export default function ProductPreview() {
    return (
        <div className="mx-auto w-full max-w-[960px] text-left">
            <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_10px_30px_color-mix(in_srgb,var(--color-on-primary)_10%,transparent)]">
                {/* Browser top bar */}
                <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                    <div aria-hidden="true" className="flex gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
                        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
                        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
                    </div>
                    <span className="mx-auto truncate rounded-full bg-subtle px-4 py-1 font-mono text-xs text-muted">
                        meetmind.app/meetings/live
                    </span>
                    <span aria-hidden="true" className="w-[42px]" />
                </div>

                <div className="grid md:grid-cols-[1.1fr_1fr]">
                    {/* Left: live transcript */}
                    <div className="flex flex-col gap-4 p-5 sm:p-6">
                        <p className="flex items-center gap-2 text-[13px] font-semibold text-muted">
                            <span aria-hidden="true" className={`h-2 w-2 rounded-full bg-status-error-dot ${styles.recDot}`} />
                            Recording <span className="font-mono">04:12</span> · Live transcript
                        </p>
                        <ul className="flex flex-col gap-3.5">
                            {transcript.map((line) => (
                                <li key={line.text} className={`flex items-start gap-2.5 ${line.className}`}>
                                    <SpeakerAvatar variant={line.speaker} />
                                    <span className="pt-0.5 text-[15px] leading-snug text-ink">{line.text}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Right: extracted tasks */}
                    <div className="flex flex-col gap-4 border-t border-line bg-canvas p-5 sm:p-6 md:border-t-0 md:border-l">
                        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
                                <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
                                <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
                            </svg>
                            Extracted tasks
                        </p>
                        <ul className="flex flex-col gap-2.5">
                            {tasks.map((task) => (
                                <li key={task.title} className={`flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 ${task.className}`}>
                                    <SpeakerAvatar variant={task.owner} />
                                    <div className="flex min-w-0 flex-1 flex-col">
                                        <span className="truncate text-sm font-bold text-ink">{task.title}</span>
                                        <span className="text-xs text-muted">{task.due}</span>
                                    </div>
                                    <span className={styles.badgeStack}>
                                        <span aria-hidden="true" className={`${badgeBase} bg-status-review-bg text-status-review-text ${styles.badgeOut}`}>
                                            To review
                                        </span>
                                        <span className={`${badgeBase} bg-status-done-bg text-status-done-text ${styles.badgeIn}`}>
                                            Sent to Trello
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}
