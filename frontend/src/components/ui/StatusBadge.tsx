
export type MeetingStatus = "uploaded" | "processing" | "to_review" | "done" | "error";

const styles: Record<MeetingStatus, { label: string; badge: string; dot: string }> = {
    uploaded: {
        label: "Importée",
        badge: "bg-status-imported-bg text-status-imported-text",
        dot: "bg-status-imported-dot",
    },
    processing: {
        label: "En traitement",
        badge: "bg-status-processing-bg text-status-processing-text",
        dot: "bg-status-processing-dot",
    },
    to_review: {
        label: "À valider",
        badge: "bg-status-review-bg text-status-review-text",
        dot: "bg-status-review-dot",
    },
    done: {
        label: "Terminée",
        badge: "bg-status-done-bg text-status-done-text",
        dot: "bg-status-done-dot",
    },
    error: {
        label: "Erreur",
        badge: "bg-status-error-bg text-status-error-text",
        dot: "bg-status-error-dot",
    },
};

export default function StatusBadge({ status }: { status: MeetingStatus }) {
    const s = styles[status];

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-badge px-2.5 py-1 text-[13px] font-semibold ${s.badge}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
            {s.label}
        </span>
    );
}
