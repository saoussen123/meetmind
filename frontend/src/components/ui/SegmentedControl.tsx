"use client";

type SegmentedControlProps<T extends string> = {
    label: string; // accessible name of the group
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
};

// Two or three exclusive choices, same look as the view switcher on /tasks
export default function SegmentedControl<T extends string>({ label, options, value, onChange }: SegmentedControlProps<T>) {
    return (
        <div role="group" aria-label={label} className="inline-flex w-fit flex-wrap rounded-btn border-[1.5px] border-line bg-subtle p-0.5">
            {options.map((option) => {
                const active = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(option.value)}
                        className={`h-8 rounded-btn px-3 text-sm whitespace-nowrap ${
                            active ? "bg-surface font-bold text-accent shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "font-semibold text-muted hover:text-ink"
                        }`}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
