import type { ApiMeeting, Meeting } from "@/types";

// 754 → "12:34", 3930 → "1:05:30" (also the recording timer and the transcript timestamps)
export function formatDuration(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

// Turns a meeting from GET /meetings into a row of MeetingsTable
export function toMeetingRow(meeting: ApiMeeting): Meeting {
    return {
        id: meeting.id,
        // No sequential number in the database yet: a short, stable reference from the id
        code: "MTG-" + meeting.id.slice(0, 6).toUpperCase(),
        title: meeting.title,
        // Creation date until the live recording sets startedAt
        startedAt: meeting.startedAt ?? meeting.createdAt,
        duration: meeting.durationSeconds === null ? null : formatDuration(meeting.durationSeconds),
        status: meeting.status,
        // Tasks and decisions come with the AI processing (Epics 3 and 4)
        tasksLabel: null,
        taskCount: null,
        decisionCount: null,
        action: meeting.status === "to_review" ? "review" : "open",
    };
}
