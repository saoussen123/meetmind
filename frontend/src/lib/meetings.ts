import type { ApiMeeting, Meeting, MeetingLanguage } from "@/types";

// Spoken languages of the transcription, in the order of the language selects
export const LANGUAGE_OPTIONS: { value: MeetingLanguage; label: string }[] = [
    { value: "fr", label: "French" },
    { value: "en", label: "English" },
    { value: "ar", label: "Arabic" },
];

export function languageLabel(language: MeetingLanguage): string {
    return LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? language;
}

// 754 → "12:34", 3930 → "1:05:30" (also the recording timer and the transcript timestamps)
export function formatDuration(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

// The date shown for a meeting: the planned day, else when the recording started, else when it was created
export function meetingDisplayDate(meeting: ApiMeeting): string {
    return meeting.meetingDate ?? meeting.startedAt ?? meeting.createdAt;
}

// Fired after a meeting is edited or deleted, so other parts of the screen
// (the sidebar badge) re-read their data without a page change
const MEETINGS_CHANGED = "meetmind:meetings-changed";

export function notifyMeetingsChanged(): void {
    window.dispatchEvent(new Event(MEETINGS_CHANGED));
}

// Returns the unsubscribe function (for a useEffect cleanup)
export function onMeetingsChanged(listener: () => void): () => void {
    window.addEventListener(MEETINGS_CHANGED, listener);
    return () => window.removeEventListener(MEETINGS_CHANGED, listener);
}

// Turns a meeting from GET /meetings into a row of MeetingsTable
export function toMeetingRow(meeting: ApiMeeting): Meeting {
    const extracted = meeting.status === "to_review" || meeting.status === "done";
    return {
        id: meeting.id,
        // No sequential number in the database yet: a short, stable reference from the id
        code: "MTG-" + meeting.id.slice(0, 6).toUpperCase(),
        title: meeting.title,
        startedAt: meetingDisplayDate(meeting),
        duration: meeting.durationSeconds === null ? null : formatDuration(meeting.durationSeconds),
        status: meeting.status,
        tasksLabel: null,
        // No task yet before the extraction: "—" instead of 0
        taskCount: extracted || meeting.taskCount ? (meeting.taskCount ?? null) : null,
        decisionCount: null,
        action: meeting.status === "to_review" ? "review" : "open",
    };
}
