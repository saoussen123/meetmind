import { TASK_STATUS_FILTERS, TASKS_VIEWS, type TasksView } from "@/lib/tasks";
import type { ApprovedTaskStatus } from "@/types";

type TasksToolbarProps = {
    search: string;
    onSearchChange: (search: string) => void;
    status: ApprovedTaskStatus | "all";
    onStatusChange: (status: ApprovedTaskStatus | "all") => void;
    overdueOnly: boolean;
    onOverdueOnlyChange: (overdueOnly: boolean) => void;
    view: TasksView;
    onViewChange: (view: TasksView) => void;
    // "My tasks": only the tasks assigned to me (the default for a member)
    mine: boolean;
    onMineChange: (mine: boolean) => void;
};

// Same look as the Meetings filters
function chipClassName(active: boolean): string {
    return `h-9 rounded-btn px-3.5 text-sm whitespace-nowrap ${
        active
            ? "border-[1.5px] border-accent bg-accent-soft font-bold text-accent"
            : "border-[1.5px] border-line bg-surface font-semibold text-ink hover:bg-subtle"
    }`;
}

export default function TasksToolbar({
    search,
    onSearchChange,
    status,
    onStatusChange,
    overdueOnly,
    onOverdueOnlyChange,
    view,
    onViewChange,
    mine,
    onMineChange,
}: TasksToolbarProps) {
    return (
        <div className="card flex flex-col gap-3 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-[340px]">
                    <label htmlFor="task-search" className="sr-only">
                        Search a task
                    </label>
                    <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                    >
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                    </svg>
                    <input
                        id="task-search"
                        type="search"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Search a task"
                        className="input h-11 pl-10"
                    />
                </div>

                {/* View switcher: a segmented control */}
                <div role="group" aria-label="View" className="flex rounded-btn border-[1.5px] border-line bg-subtle p-0.5">
                    {TASKS_VIEWS.map((v) => {
                        const active = view === v.value;
                        return (
                            <button
                                key={v.value}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onViewChange(v.value)}
                                className={`h-8 rounded-btn px-3 text-sm whitespace-nowrap ${
                                    active ? "bg-surface font-bold text-accent shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "font-semibold text-muted hover:text-ink"
                                }`}
                            >
                                {v.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" aria-pressed={mine} onClick={() => onMineChange(!mine)} className={chipClassName(mine)}>
                    My tasks
                </button>
                <span aria-hidden="true" className="mx-1.5 hidden h-6 w-px bg-line sm:block" />
                <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
                    {TASK_STATUS_FILTERS.map((f) => (
                        <button key={f.value} type="button" aria-pressed={status === f.value} onClick={() => onStatusChange(f.value)} className={chipClassName(status === f.value)}>
                            {f.label}
                        </button>
                    ))}
                </div>
                <span aria-hidden="true" className="mx-1.5 hidden h-6 w-px bg-line sm:block" />
                <button type="button" aria-pressed={overdueOnly} onClick={() => onOverdueOnlyChange(!overdueOnly)} className={chipClassName(overdueOnly)}>
                    Overdue only
                </button>
            </div>
        </div>
    );
}
