import Link from "next/link";

type CardHeaderProps = {
    id: string; // used by the section's aria-labelledby
    title: string;
    count?: number;
    meta?: React.ReactNode; // small line under the title
    linkLabel?: string;
    linkHref?: string;
    external?: boolean; // opens linkHref in a new tab
};

// Title row shared by the dashboard cards: "Needs your review  2 ........ View all"
export default function CardHeader({ id, title, count, meta, linkLabel, linkHref, external = false }: CardHeaderProps) {
    const linkClassName = "shrink-0 text-[15px] font-bold";

    return (
        <div className="flex items-center justify-between gap-4 px-6 py-4">
            <div className="min-w-0">
                <h2 id={id} className="flex items-center gap-2.5 text-lg font-bold text-ink">
                    {title}
                    {count !== undefined && (
                        <span className="rounded-badge bg-status-review-bg px-2 py-0.5 text-[13px] font-bold text-status-review-text">
                            {count}
                        </span>
                    )}
                </h2>
                {meta}
            </div>

            {linkLabel &&
                linkHref &&
                (external ? (
                    <a href={linkHref} target="_blank" rel="noopener noreferrer" className={linkClassName}>
                        {linkLabel}
                    </a>
                ) : (
                    <Link href={linkHref} className={linkClassName}>
                        {linkLabel}
                    </Link>
                ))}
        </div>
    );
}
