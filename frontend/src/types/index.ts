// Shapes returned by the backend (backend/src/modules/auth/auth.service.ts)

export type User = {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
};

export type AuthResponse = {
    accessToken: string;
    user: User;
};

// Same values as MEETING_STATUSES in backend/src/modules/meetings/meeting.entity.ts
export type MeetingStatus = "draft" | "recording" | "processing" | "to_review" | "done" | "error";

// Spoken languages of the live transcription (MEETING_LANGUAGES in the backend)
export type MeetingLanguage = "en" | "fr" | "ar";

// A meeting as returned by the /meetings routes (backend/src/modules/meetings/meeting.entity.ts)
export type ApiMeeting = {
    id: string;
    title: string;
    status: MeetingStatus;
    language: MeetingLanguage;
    meetingDate: string | null; // "YYYY-MM-DD", the planned day chosen by the user
    participants: string[]; // names or emails
    startedAt: string | null; // ISO date-time, set when the recording starts
    endedAt: string | null;
    durationSeconds: number | null;
    createdById: string;
    createdAt: string; // ISO date-time
    updatedAt: string;
};

// A final segment saved during the live recording (GET /meetings/:id/transcript)
export type TranscriptSegment = {
    id: string;
    meetingId: string;
    speaker: string | null; // "S1", "S2"… from speaker diarization
    text: string;
    startTime: number; // seconds from the start of the recording
    endTime: number;
    createdAt: string;
};

// Sent live by the backend while recording ("transcript" socket event)
export type LiveTranscriptEvent = {
    type: "partial" | "final";
    text: string;
    speaker: string | null;
    startTime: number;
    endTime: number;
    id?: string; // set on finals, once saved
};

// What the create / edit forms send (POST /meetings, PATCH /meetings/:id).
// The status is never sent: it follows the recording and the review.
export type MeetingInput = {
    title: string;
    language: MeetingLanguage;
    meetingDate: string | null;
    participants: string[];
};

// A row of MeetingsTable and of the dashboard lists (built by lib/meetings.ts → toMeetingRow)
export type Meeting = {
    id: string;
    code: string;
    title: string;
    startedAt: string; // date shown in the lists (lib/meetings.ts → meetingDisplayDate)
    duration: string | null; // null until the recording is processed
    status: MeetingStatus;
    tasksLabel: string | null;
    taskCount: number | null;
    decisionCount: number | null;
    action: "review" | "open";
};

// GET /dashboard/summary (backend/src/modules/dashboard/dashboard.service.ts).
// Tasks and Trello have no backend yet: the dashboard shows placeholders for them.
export type DashboardSummary = {
    meetingsThisMonth: number; // created this calendar month
    meetingsLastMonth: number;
    toReviewCount: number;
    needsReview: ApiMeeting[]; // status to_review, newest first, max 5
    recentMeetings: ApiMeeting[]; // any status, newest first, max 5
};
