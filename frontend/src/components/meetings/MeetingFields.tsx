"use client";

import { useId, useState } from "react";
import { LANGUAGE_OPTIONS } from "@/lib/meetings";
import { EMAIL_MAX, PARTICIPANT_NAME_MAX, participantProblem } from "@/lib/participants";
import type { MeetingInput, MeetingLanguage, Participant } from "@/types";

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
    // Never undefined, even if a caller passes a partial meeting. Always one row to type in.
    const participants: Participant[] = value.participants?.length ? value.participants : [{ name: "" }];
    // Rows whose email field was left: their error shows (not while typing)
    const [touched, setTouched] = useState<Set<number>>(() => new Set());

    function update(changes: Partial<MeetingInput>) {
        onChange({ ...value, ...changes });
    }

    function updateParticipant(index: number, changes: Partial<Participant>) {
        update({ participants: participants.map((p, i) => (i === index ? { ...p, ...changes } : p)) });
    }

    function removeParticipant(index: number) {
        update({ participants: participants.filter((_, i) => i !== index) });
        // The rows after it move up
        setTouched(new Set([...touched].filter((i) => i !== index).map((i) => (i > index ? i - 1 : i))));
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

            <fieldset className="flex flex-col gap-2">
                <legend className="label">Participants</legend>
                <p id={`${id}-participants-hint`} className="text-[13px] text-muted">
                    Add their email to send each person their tasks once you approve them.
                </p>
                <ul className="flex flex-col gap-2">
                    {participants.map((participant, index) => {
                        const problem = touched.has(index) ? participantProblem(participant) : null;
                        const errorId = `${id}-participant-${index}-error`;
                        const label = participant.name.trim() || `participant ${index + 1}`;
                        return (
                            <li key={index} className="flex flex-col gap-1">
                                <div className="flex items-start gap-2">
                                    <input
                                        value={participant.name}
                                        onChange={(e) => updateParticipant(index, { name: e.target.value })}
                                        placeholder="Name"
                                        aria-label={`Name of participant ${index + 1}`}
                                        maxLength={PARTICIPANT_NAME_MAX}
                                        className="input min-w-0 flex-1"
                                    />
                                    <input
                                        type="email"
                                        value={participant.email ?? ""}
                                        onChange={(e) => updateParticipant(index, { email: e.target.value })}
                                        onBlur={() => setTouched(new Set(touched).add(index))}
                                        placeholder="Email (optional)"
                                        aria-label={`Email of ${label}`}
                                        aria-invalid={Boolean(problem)}
                                        aria-describedby={problem ? errorId : `${id}-participants-hint`}
                                        maxLength={EMAIL_MAX}
                                        className="input min-w-0 flex-1"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => removeParticipant(index)}
                                        aria-label={`Remove ${label}`}
                                        className="flex h-[46px] w-10 shrink-0 items-center justify-center rounded-btn text-xl text-muted hover:bg-subtle hover:text-ink"
                                    >
                                        ×
                                    </button>
                                </div>
                                {problem && (
                                    <p id={errorId} className="text-[13px] font-medium text-danger">
                                        {problem}
                                    </p>
                                )}
                            </li>
                        );
                    })}
                </ul>
                <button
                    type="button"
                    onClick={() => update({ participants: [...participants, { name: "" }] })}
                    className="w-fit text-sm font-semibold text-accent hover:text-accent-hover hover:underline"
                >
                    + Add participant
                </button>
            </fieldset>
        </div>
    );
}
