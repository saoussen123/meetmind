type StatCardProps = {
    label: string;
    value: number;
    valueClassName?: string;
};

export default function StatCard({ label, value, valueClassName = "text-ink" }: StatCardProps) {
    return (
        <div className="card flex flex-col gap-1.5 px-5 py-[18px]">
            <span className="text-sm font-semibold text-muted">{label}</span>
            <span className={`text-[30px] leading-none font-extrabold ${valueClassName}`}>{value}</span>
        </div>
    );
}
