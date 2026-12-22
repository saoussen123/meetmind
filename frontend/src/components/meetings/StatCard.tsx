type StatCardProps = {
    label: string;
    value: number | string; // "—" when the data does not exist yet
    valueClassName?: string;
    // Optional extras (dashboard); without them the card renders exactly as on the Meetings page
    icon?: React.ReactNode;
    iconClassName?: string;
    hint?: string;
};

export default function StatCard({
    label,
    value,
    valueClassName = "text-ink",
    icon,
    iconClassName = "bg-accent-soft text-accent",
    hint,
}: StatCardProps) {
    const labelElement = <span className="text-sm font-semibold text-muted">{label}</span>;

    return (
        <div className={`card flex flex-col ${icon || hint ? "gap-3" : "gap-1.5"} px-5 py-[18px]`}>
            {icon ? (
                <div className="flex items-center gap-2.5">
                    <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-btn ${iconClassName}`}>
                        {icon}
                    </span>
                    {labelElement}
                </div>
            ) : (
                labelElement
            )}
            <span className={`text-[30px] leading-none font-extrabold ${valueClassName}`}>{value}</span>
            {hint && <span className="text-sm text-muted">{hint}</span>}
        </div>
    );
}
