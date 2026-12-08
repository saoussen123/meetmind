"use client";

import { useState } from "react";
import Modal from "@/components/ui/Modal";
import { ApiError, deleteMeeting } from "@/lib/api";
import type { ApiMeeting } from "@/types";

type DeleteMeetingModalProps = {
    // The meeting to delete; null = closed
    meeting: ApiMeeting | null;
    onClose: () => void;
    onDeleted: (meeting: ApiMeeting) => void;
    onUnauthorized: () => void;
};

export default function DeleteMeetingModal({ meeting, onClose, onDeleted, onUnauthorized }: DeleteMeetingModalProps) {
    const [error, setError] = useState("");
    const [isDeleting, setIsDeleting] = useState(false);
    const recording = meeting?.status === "recording";

    function close() {
        setError("");
        onClose();
    }

    async function handleDelete() {
        if (!meeting) return;
        setError("");
        setIsDeleting(true);
        try {
            await deleteMeeting(meeting.id);
            setIsDeleting(false);
            onDeleted(meeting);
        } catch (err) {
            setIsDeleting(false);
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
        }
    }

    return (
        <Modal
            open={meeting !== null}
            onClose={close}
            dismissible={!isDeleting}
            title="Delete meeting"
            footer={
                <>
                    <button type="button" onClick={close} disabled={isDeleting} className="btn-outline disabled:opacity-60">
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        disabled={recording || isDeleting}
                        aria-describedby={recording ? "delete-recording-hint" : undefined}
                        className="btn-primary disabled:opacity-60"
                    >
                        {isDeleting ? "Deleting…" : "Delete"}
                    </button>
                </>
            }
        >
            {meeting && (
                <div className="flex flex-col gap-4">
                    <p className="text-[15px] text-ink">
                        Delete «<strong className="font-bold">{meeting.title}</strong>»? Its transcript will be deleted too. This cannot be undone.
                    </p>
                    {recording && (
                        <p id="delete-recording-hint" className="rounded-btn bg-status-review-bg px-4 py-2.5 text-sm font-medium text-status-review-text">
                            This meeting is being recorded. Stop the recording before deleting it.
                        </p>
                    )}
                    {error && (
                        <p role="alert" className="rounded-btn bg-status-error-bg px-4 py-2.5 text-sm font-medium text-status-error-text">
                            {error}
                        </p>
                    )}
                </div>
            )}
        </Modal>
    );
}
