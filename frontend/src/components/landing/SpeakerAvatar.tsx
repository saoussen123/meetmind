type SpeakerAvatarProps = {
    variant: "a" | "b";
    size?: number;
};

const variants = {
    a: { label: "Speaker A", circle: "bg-accent-soft text-accent" },
    b: { label: "Speaker B", circle: "bg-speaker-b-soft text-speaker-b" },
} as const;

// Anonymous speaker: a silhouette in a colored circle, no name
export default function SpeakerAvatar({ variant, size = 24 }: SpeakerAvatarProps) {
    const v = variants[variant];
    const icon = Math.round(size * 0.62);

    return (
        <span
            role="img"
            aria-label={v.label}
            className={`flex shrink-0 items-center justify-center rounded-full ${v.circle}`}
            style={{ width: size, height: size }}
        >
            <svg aria-hidden="true" width={icon} height={icon} viewBox="0 0 24 24" fill="currentColor">
                {variant === "a" ? (
                    <>
                        {/* Man: short hair */}
                        <circle cx="12" cy="8" r="4.2" />
                        <path d="M3.5 22c0-4.6 3.8-7.6 8.5-7.6s8.5 3 8.5 7.6z" />
                    </>
                ) : (
                    <>
                        {/* Woman: bob haircut */}
                        <path d="M12 2.6c-3.2 0-5.4 2.4-5.4 5.6 0 2.4-.6 4.1-1.7 5.5 1.7.8 4 1.1 7.1 1.1s5.4-.3 7.1-1.1c-1.1-1.4-1.7-3.1-1.7-5.5 0-3.2-2.2-5.6-5.4-5.6z" />
                        <path d="M3.5 22c0-4.3 3.6-6.6 8.5-6.6s8.5 2.3 8.5 6.6z" />
                    </>
                )}
            </svg>
        </span>
    );
}
