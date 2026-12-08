import CardHeader from "@/components/dashboard/CardHeader";

// Placeholder until the tasks extracted from meetings exist in the backend
export default function UpcomingDeadlines() {
    return (
        <section aria-labelledby="deadlines-title" className="card">
            <CardHeader id="deadlines-title" title="Upcoming deadlines" linkLabel="All tasks →" linkHref="/tasks" />
            <div className="flex flex-col items-center gap-1 border-t border-line px-6 py-8 text-center">
                <p className="text-[15px] text-muted">No tasks yet</p>
                <p className="text-[13px] text-muted">Deadlines appear here once tasks are extracted from your meetings.</p>
            </div>
        </section>
    );
}
