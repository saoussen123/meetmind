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

// A meeting as returned by the /meetings routes (backend/src/modules/meetings/meeting.entity.ts)
export type ApiMeeting = {
    id: string;
    title: string;
    status: MeetingStatus;
    startedAt: string | null; // ISO date-time, set when the recording starts
    endedAt: string | null;
    durationSeconds: number | null;
    createdById: string;
    createdAt: string; // ISO date-time
    updatedAt: string;
};

// A row of MeetingsTable (built by lib/meetings.ts → toMeetingRow, or mock rows on the dashboard)
export type Meeting = {
    id: string;
    code: string;
    title: string;
    startedAt: string; // date-time shown in the lists (creation date until the recording starts)
    duration: string | null; // null until the recording is processed
    status: MeetingStatus;
    tasksLabel: string | null;
    taskCount: number | null;
    decisionCount: number | null;
    action: "review" | "open";
};

// Dashboard shapes (mock data in lib/mock-dashboard.ts until the meetings/tasks backend exists)

export type TaskStatus = "todo" | "doing" | "done";

// A task validated by the user (extracted from a meeting)
export type Task = {
    id: string;
    title: string;
    assignee: string;
    dueDate: string; // YYYY-MM-DD
    status: TaskStatus;
    meetingId: string;
    syncedToTrello: boolean;
};

export type TrelloList = "To Do" | "Doing" | "Done";

// A card created on the Trello board when validated tasks are sent
export type TrelloCard = {
    id: string;
    title: string;
    list: TrelloList;
    meetingId: string;
    createdAt: string; // local date-time
    url: string;
};

export type TrelloBoard = {
    name: string;
    url: string;
    connected: boolean;
};

// Aggregates the UI does not list item by item (future GET /dashboard/summary)
export type DashboardSummary = {
    meetingsThisMonth: number;
    meetingsLastMonth: number;
    tasksInProgress: number;
};
