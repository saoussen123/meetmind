import CardHeader from "@/components/dashboard/CardHeader";
import Assignee from "@/components/tasks/Assignee";
import DueDate from "@/components/tasks/DueDate";

import type { ApiTask } from "@/types";

export const UPCOMING_DEADLINES_LIMIT = 3;

// The next tasks to finish, by due date (overdue ones first): not done, with a date
export function upcomingDeadlines(tasks: ApiTask[]): ApiTask[] {
    return tasks.filter((t) => t.status !== "done" && t.dueDate !== null).slice(0, UPCOMING_DEADLINES_LIMIT);
}

// tasks: GET /tasks, already sorted (overdue first, then by due date)
export default function UpcomingDeadlines({ tasks }: { tasks: ApiTask[] }) {
    const upcoming = upcomingDeadlines(tasks);

    return (
        <section aria-labelledby="deadlines-title" className="card">
            <CardHeader id="deadlines-title" title="Upcoming deadlines" linkLabel="All tasks →" linkHref="/tasks" />
            {upcoming.length === 0 ? (
                <div className="flex flex-col items-center gap-1 border-t border-line px-6 py-8 text-center">
                    <p className="text-[15px] text-muted">No upcoming deadlines</p>
                    <p className="text-[13px] text-muted">Approved tasks with a due date appear here.</p>
                </div>
            ) : (
                <ul>
                    {upcoming.map((task) => (
                        <li key={task.id} className="flex items-start justify-between gap-4 border-t border-line px-6 py-3.5">
                            <div className="flex min-w-0 flex-col gap-1.5">
                                <p className="text-[15px] font-bold text-ink">{task.title}</p>
                                <p className="truncate text-[13px] text-muted">{task.meeting.title}</p>
                                <Assignee task={task} />
                            </div>
                            <DueDate task={task} />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
