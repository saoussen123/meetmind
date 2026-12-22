import LogoLink from "@/components/ui/LogoLink";

type LogoProps = {
    size?: "sm" | "md" | "lg";
    withText?: boolean;
    // When set, the logo links there (e.g. "/" to go back to the landing page)
    href?: string;
    // Extra classes for the "MeetMind" text (e.g. hidden on small screens)
    textClassName?: string;
};

const sizes = {
    sm: { box: 34, icon: 18, dot: 6, dotOffset: 6, text: "text-xl" },
    md: { box: 40, icon: 22, dot: 7, dotOffset: 8, text: "text-[22px]" },
    lg: { box: 56, icon: 30, dot: 10, dotOffset: 11, text: "text-3xl" },
};

export default function Logo({ size = "md", withText = true, href, textClassName = "" }: LogoProps) {
    const s = sizes[size];

    const logo = (
        <div className="flex items-center gap-2.5">
            <div
                className="relative flex items-center justify-center rounded-lg bg-accent"
                style={{ width: s.box, height: s.box }}
            >
                <svg
                    aria-hidden="true"
                    width={s.icon}
                    height={s.icon}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--color-surface)"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                >
                    <path d="M5 9v6" />
                    <path d="M9.5 6v12" />
                    <path d="M14 9v6" />
                </svg>
                <span
                    className="absolute rounded-full bg-primary"
                    style={{ width: s.dot, height: s.dot, top: s.dotOffset, right: s.dotOffset }}
                />
            </div>

            {withText && (
                <span className={`${s.text} font-extrabold tracking-tight text-ink ${textClassName}`}>
                    MeetMind
                </span>
            )}
        </div>
    );

    if (!href) {
        return logo;
    }

    return <LogoLink href={href}>{logo}</LogoLink>;
}
