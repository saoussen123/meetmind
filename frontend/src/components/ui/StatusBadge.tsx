import type { MeetingStatus } from "@/types";

// Re-exported for the components that import it from here
export type { MeetingStatus };

const styles: Record<MeetingStatus, { label: string; badge: string; dot: string }> = {
    draft: {
        label: "Draft",
        badge: "bg-status-imported-bg text-status-imported-text",
        dot: "bg-status-imported-dot",
    },
    // Red, like the record button (uses the error status tokens)
    recording: {
        label: "Recording",
        badge: "bg-status-error-bg text-status-error-text",
        dot: "bg-status-error-dot",
    },
    processing: {
        label: "Processing",
        badge: "bg-status-processing-bg text-status-processing-text",
        dot: "bg-status-processing-dot",
    },
    to_review: {
        label: "To review",
        badge: "bg-status-review-bg text-status-review-text",
        dot: "bg-status-review-dot",
    },
    done: {
        label: "Done",
        badge: "bg-status-done-bg text-status-done-text",
        dot: "bg-status-done-dot",
    },
    error: {
        label: "Error",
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
