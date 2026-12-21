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
    summary: string | null; // written by the AI extraction
    errorMessage: string | null; // why the last extraction failed (status "error"); null otherwise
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

// ===== AI extraction and review (GET /meetings/:id/results, POST /meetings/:id/review) =====

// proposed: waiting for the review · todo / in_progress / done: approved · rejected: refused in the review
export type TaskStatus = "proposed" | "todo" | "in_progress" | "done" | "rejected";

export type Decision = {
    id: string;
    text: string;
    sourceQuote: string; // the sentence of the transcript it comes from
};

export type MeetingTask = {
    id: string;
    position: number;
    title: string;
    description: string | null;
    assigneeName: string | null;
    assigneeEmail: string | null;
    dueDate: string | null; // YYYY-MM-DD
    sourceQuote: string;
    status: TaskStatus;
};

export type MeetingResults = {
    summary: string | null;
    errorMessage: string | null;
    decisions: Decision[];
    tasks: MeetingTask[]; // in the AI's order
};

export type ReviewAction = "approve" | "edit" | "reject";

// One proposed task in POST /meetings/:id/review; the fields only with "edit" (null clears one)
export type TaskReview = {
    id: string;
    action: ReviewAction;
    title?: string;
    assigneeName?: string | null;
    dueDate?: string | null;
};

// The statuses of an approved task (the /tasks page)
export type ApprovedTaskStatus = Extract<TaskStatus, "todo" | "in_progress" | "done">;

// GET /tasks and PATCH /tasks/:id (backend/src/modules/tasks/tasks.service.ts)
export type ApiTask = {
    id: string;
    title: string;
    description: string | null;
    assigneeName: string | null;
    assigneeEmail: string | null;
    dueDate: string | null; // YYYY-MM-DD
    status: ApprovedTaskStatus;
    sourceQuote: string;
    createdAt: string;
    // date: the planned day (YYYY-MM-DD), else when the recording started / the meeting was created
    meeting: { id: string; title: string; date: string };
};

// GET /tasks query; assignee: a name or an email, "unassigned" for none
export type TaskFilters = {
    status?: ApprovedTaskStatus;
    assignee?: string;
    meetingId?: string;
    search?: string;
    overdue?: boolean;
};

// GET /tasks/summary; overdue = due before today and not done
export type TasksSummary = {
    todo: number;
    inProgress: number;
    done: number;
    overdue: number;
};

// PATCH /tasks/:id: only the fields sent change; null clears the assignee or the date
export type TaskUpdate = {
    status?: ApprovedTaskStatus;
    title?: string;
    assigneeName?: string | null;
    assigneeEmail?: string | null;
    dueDate?: string | null;
};

// GET /dashboard/summary (backend/src/modules/dashboard/dashboard.service.ts).
// The task counts come from GET /tasks/summary; Trello has no backend yet.
export type DashboardSummary = {
    meetingsThisMonth: number; // created this calendar month
    meetingsLastMonth: number;
    toReviewCount: number;
    tasksToValidate: number; // tasks proposed by the AI, waiting for a review
    needsReview: ApiMeeting[]; // status to_review, newest first, max 5
    recentMeetings: ApiMeeting[]; // any status, newest first, max 5
};
