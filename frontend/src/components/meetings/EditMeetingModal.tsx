"use client";

import { useId, useState } from "react";
import MeetingFields from "@/components/meetings/MeetingFields";
import Modal from "@/components/ui/Modal";
import { ApiError, updateMeeting } from "@/lib/api";
import { prepareParticipants } from "@/lib/participants";
import type { ApiMeeting, MeetingInput } from "@/types";

type EditMeetingModalProps = {
    // The meeting being edited; null = closed
    meeting: ApiMeeting | null;
    onClose: () => void;
    onSaved: (meeting: ApiMeeting) => void;
    // 401: the page sends the user back to /login
    onUnauthorized: () => void;
};

export default function EditMeetingModal({ meeting, onClose, onSaved, onUnauthorized }: EditMeetingModalProps) {
    return (
        <Modal open={meeting !== null} onClose={onClose} title="Edit meeting">
            {/* Remounted for each meeting, so the form starts from its current values */}
            {meeting && <EditForm key={meeting.id} meeting={meeting} onClose={onClose} onSaved={onSaved} onUnauthorized={onUnauthorized} />}
        </Modal>
    );
}

function EditForm({ meeting, onClose, onSaved, onUnauthorized }: { meeting: ApiMeeting } & Omit<EditMeetingModalProps, "meeting">) {
    const formId = useId();
    // ?? defaults: a backend that predates these fields (not restarted after the migration) omits them
    const [value, setValue] = useState<MeetingInput>({
        title: meeting.title,
        language: meeting.language,
        meetingDate: meeting.meetingDate ?? null,
        participants: meeting.participants ?? [],
    });
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const languageLocked = meeting.status !== "draft";

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!value.title.trim()) {
            setError("Please enter a meeting title.");
            return;
        }
        const { participants, error: participantsError } = prepareParticipants(value.participants);
        if (participantsError) {
            setError(participantsError);
            return;
        }

        setError("");
        setIsSaving(true);
        try {
            const saved = await updateMeeting(meeting.id, {
                title: value.title.trim(),
                meetingDate: value.meetingDate,
                participants,
                // Not sent once recorded: the backend refuses a change (400)
                ...(languageLocked ? {} : { language: value.language }),
            });
            onSaved(saved);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setIsSaving(false);
        }
    }

    return (
        <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <MeetingFields value={value} onChange={setValue} titleInvalid={Boolean(error) && !value.title.trim()} languageLocked={languageLocked} />

            {error && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {error}
                </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                <button type="button" onClick={onClose} className="btn-outline">
                    Cancel
                </button>
                <button type="submit" disabled={isSaving} className="btn-primary disabled:opacity-60">
                    {isSaving ? "Saving…" : "Save changes"}
                </button>
            </div>
        </form>
    );
}
