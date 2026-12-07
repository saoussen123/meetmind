"use client";

import { useId, useState } from "react";
import { LANGUAGE_OPTIONS } from "@/lib/meetings";
import type { MeetingInput, MeetingLanguage } from "@/types";

type MeetingFieldsProps = {
    value: MeetingInput;
    onChange: (value: MeetingInput) => void;
    // Marks the title as invalid (empty on submit)
    titleInvalid?: boolean;
    // The language is sent to the transcription: it cannot change once recorded
    languageLocked?: boolean;
};

// Title, date, language and participants: shared by /meetings/new and the edit modal
export default function MeetingFields({ value, onChange, titleInvalid = false, languageLocked = false }: MeetingFieldsProps) {
    const id = useId();
    const [participantInput, setParticipantInput] = useState("");
    // Never undefined, even if a caller passes a partial meeting
    const participants = value.participants ?? [];

    function update(changes: Partial<MeetingInput>) {
        onChange({ ...value, ...changes });
    }

    function addParticipant() {
        const participant = participantInput.trim().replace(/,$/, "");
        if (participant && !participants.includes(participant)) {
            update({ participants: [...participants, participant] });
        }
        setParticipantInput("");
    }

    function handleParticipantKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addParticipant();
        } else if (e.key === "Backspace" && !participantInput && participants.length > 0) {
            update({ participants: participants.slice(0, -1) });
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-title`} className="label">Meeting title *</label>
                <input
                    id={`${id}-title`}
                    value={value.title}
                    onChange={(e) => update({ title: e.target.value })}
                    placeholder="Sprint planning – week 43"
                    required
                    maxLength={200}
                    aria-invalid={titleInvalid}
                    className="input"
                />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                    <label htmlFor={`${id}-date`} className="label">Date</label>
                    <input
                        id={`${id}-date`}
                        type="date"
                        value={value.meetingDate ?? ""}
                        onChange={(e) => update({ meetingDate: e.target.value || null })}
                        className="input"
                    />
                </div>
                <div className="flex flex-col gap-2">
                    <label htmlFor={`${id}-language`} className="label">Spoken language</label>
                    <select
                        id={`${id}-language`}
                        value={value.language}
                        onChange={(e) => update({ language: e.target.value as MeetingLanguage })}
                        disabled={languageLocked}
                        aria-describedby={languageLocked ? `${id}-language-hint` : undefined}
                        className="input disabled:bg-subtle disabled:text-muted"
                    >
                        {LANGUAGE_OPTIONS.map((lang) => (
                            <option key={lang.value} value={lang.value}>
                                {lang.label}
                            </option>
                        ))}
                    </select>
                    {languageLocked && (
                        <p id={`${id}-language-hint`} className="text-[13px] text-muted">
                            The language can only be changed before the recording starts.
                        </p>
                    )}
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-participants`} className="label">Participants</label>
                <div className="flex min-h-[46px] flex-wrap items-center gap-2 rounded-btn border border-line-strong bg-surface px-2 py-1.5 focus-within:border-violet focus-within:ring-[3px] focus-within:ring-status-processing-bg">
                    {participants.map((participant) => (
                        <span key={participant} className="inline-flex items-center gap-1.5 rounded-badge bg-violet-soft px-2.5 py-1 text-sm font-semibold text-ink">
                            {participant}
                            <button
                                type="button"
                                onClick={() => update({ participants: participants.filter((p) => p !== participant) })}
                                aria-label={`Remove ${participant}`}
                                className="text-muted hover:text-ink"
                            >
                                ×
                            </button>
                        </span>
                    ))}
                    <input
                        id={`${id}-participants`}
                        value={participantInput}
                        onChange={(e) => setParticipantInput(e.target.value)}
                        onKeyDown={handleParticipantKeyDown}
                        onBlur={addParticipant}
                        placeholder="Add an email…"
                        className="min-w-[160px] flex-1 bg-transparent px-1.5 text-[15px] text-ink placeholder:text-muted focus:outline-none"
                    />
                </div>
            </div>
        </div>
    );
}
