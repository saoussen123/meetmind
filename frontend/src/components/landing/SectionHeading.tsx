type SectionHeadingProps = {
    id: string; // used by the section's aria-labelledby
    eyebrow: string;
    title: string;
    subtitle?: string;
};

// "HOW IT WORKS" eyebrow + title + optional subtitle, centered
export default function SectionHeading({ id, eyebrow, title, subtitle }: SectionHeadingProps) {
    return (
        <div className="mx-auto flex max-w-[640px] flex-col items-center gap-3 text-center">
            <p className="text-xs font-bold tracking-[0.14em] text-accent uppercase">{eyebrow}</p>
            <h2 id={id} className="text-[28px] leading-tight font-extrabold tracking-tight text-ink sm:text-[36px]">
                {title}
            </h2>
            {subtitle && <p className="text-base text-muted sm:text-[17px]">{subtitle}</p>}
        </div>
    );
}
