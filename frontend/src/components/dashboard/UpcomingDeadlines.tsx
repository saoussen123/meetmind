import CardHeader from "@/components/dashboard/CardHeader";
import { dayAndMonth, daysFromToday, plural } from "@/lib/dates";
import type { Task } from "@/types";

export default function UpcomingDeadlines({ tasks }: { tasks: Task[] }) {
    return (
        <section aria-labelledby="deadlines-title" className="card">
            <CardHeader id="deadlines-title" title="Upcoming deadlines" linkLabel="All tasks →" linkHref="/tasks" />

            {tasks.length === 0 ? (
                <p className="border-t border-line px-6 py-8 text-center text-muted">No upcoming deadline.</p>
            ) : (
                <ul>
                    {tasks.map((task) => {
                        const daysLeft = daysFromToday(task.dueDate);
                        const overdue = daysLeft < 0;
                        const { day, month } = dayAndMonth(task.dueDate);

                        return (
                            <li key={task.id} className="flex items-center gap-4 border-t border-line px-6 py-4">
                                <span
                                    className={`flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-btn border ${
                                        overdue
                                            ? "border-status-error-dot/40 bg-status-error-bg text-status-error-text"
                                            : "border-line text-ink"
                                    }`}
                                >
                                    <span className="text-lg leading-none font-extrabold">{day}</span>
                                    <span className="mt-1 text-[11px] font-bold uppercase">{month}</span>
                                </span>

                                <div className="min-w-0 flex-1">
                                    <h3 className="text-base font-bold text-ink">{task.title}</h3>
                                    <p className="text-[15px] text-muted">
                                        {task.assignee}
                                        {overdue && ` · overdue ${plural(-daysLeft, "day")}`}
                                    </p>
                                </div>

                                {task.syncedToTrello && (
                                    <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-sky-dark">
                                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-dark" />
                                        Trello
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
