import CardHeader from "@/components/dashboard/CardHeader";

// Placeholder until the Trello integration exists in the backend
export default function TrelloActivity() {
    return (
        <section aria-labelledby="trello-activity-title" className="card">
            <CardHeader id="trello-activity-title" title="Recently sent to Trello" />
            <div className="flex flex-col items-center gap-1 border-t border-line px-6 py-8 text-center">
                <p className="text-[15px] text-muted">Trello not connected yet</p>
                <p className="text-[13px] text-muted">Approved tasks will appear here once they are sent to Trello.</p>
            </div>
        </section>
    );
}
