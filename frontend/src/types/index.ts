// Shapes returned by the backend (backend/src/modules/auth/auth.service.ts)

export type User = {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    // Loaded by AuthGuard (GET /users/me); absent in the login / register answers
    jobTitle?: string | null;
};

export type AuthResponse = {
    accessToken: string;
    user: User;
    // Sign-up from an invite link: the workspace just joined
    joinedWorkspaceId?: string;
};

// Same values as MEETING_STATUSES in backend/src/modules/meetings/meeting.entity.ts
export type MeetingStatus = "draft" | "recording" | "processing" | "to_review" | "done" | "error";

// Spoken languages of the live transcription (MEETING_LANGUAGES in the backend)
export type MeetingLanguage = "en" | "fr" | "ar";

// A meeting participant: the email is used to notify them of their tasks
export type Participant = { name: string; email?: string };

// A meeting as returned by the /meetings routes (backend/src/modules/meetings/meeting.entity.ts)
export type ApiMeeting = {
    id: string;
    title: string;
    status: MeetingStatus;
    language: MeetingLanguage;
    meetingDate: string | null; // "YYYY-MM-DD", the planned day chosen by the user
    participants: Participant[];
    summary: string | null; // written by the AI extraction
    errorMessage: string | null; // why the last extraction failed (status "error"); null otherwise
    startedAt: string | null; // ISO date-time, set when the recording starts
    endedAt: string | null;
    durationSeconds: number | null;
    // The Trello board of this meeting, saved at the review (null before, or without Trello)
    trelloBoardId: string | null;
    trelloBoardName: string | null;
    trelloBoardUrl: string | null;
    trelloListId: string | null;
    trelloListName: string | null;
    createdById: string;
    createdAt: string; // ISO date-time
    updatedAt: string;
    // Only in the lists (GET /meetings, GET /dashboard/summary): the proposed tasks of a meeting to review,
    // else every task except the rejected ones
    taskCount?: number;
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
    participants: Participant[];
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
    taskCount: number | null; // proposed tasks while status is to_review; null before the extraction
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
    // The workspace member it is assigned to: a "Member" can change the status of their own tasks only
    assigneeUserId: string | null;
    dueDate: string | null; // YYYY-MM-DD
    status: ApprovedTaskStatus;
    sourceQuote: string;
    createdAt: string;
    // Trello: the card once sent, or why the last send failed (retry with POST /trello/tasks/:id/send)
    trelloCardUrl: string | null;
    sentToTrelloAt: string | null;
    trelloError: string | null;
    // Email to the assignee: when it was sent, or why it failed (resend with POST /tasks/:id/notify)
    notifiedAt: string | null;
    notifyError: string | null;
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
    mine?: boolean; // "My tasks": assigned to the current user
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
// The task counts come from GET /tasks/summary, the Trello ones from GET /trello/recent.
export type DashboardSummary = {
    meetingsThisMonth: number; // created this calendar month
    meetingsLastMonth: number;
    toReviewCount: number;
    tasksToValidate: number; // tasks proposed by the AI, waiting for a review
    needsReview: ApiMeeting[]; // status to_review, newest first, max 5
    recentMeetings: ApiMeeting[]; // any status, newest first, max 5
};

// ===== Trello (backend/src/modules/trello/trello.service.ts) =====

// GET /trello/status; configured: the server has a TRELLO_API_KEY
export type TrelloStatus = {
    configured: boolean;
    connected: boolean;
    username: string | null;
    boardId: string | null;
    boardName: string | null;
    boardUrl: string | null;
    listId: string | null;
    listName: string | null;
    targetConnectedByMe: boolean; // the workspace's board was chosen with my Trello account
};

export type TrelloBoard = { id: string; name: string; url?: string };
export type TrelloList = { id: string; name: string };

// A board and one of its lists (PATCH /trello/target, the review's trelloTarget)
export type TrelloTarget = { boardId: string; boardName: string; listId: string; listName: string };

// POST /trello/boards: the new board (5 lists) and its "To Do" list, now the default target
export type CreatedBoard = TrelloTarget & { boardUrl: string | null };

// The Trello part of POST /meetings/:id/review, only for this meeting (nothing = the default board)
export type TrelloReviewChoice = { trelloTarget?: TrelloTarget; newBoardName?: string };

// What happened on Trello after a review (approved tasks are sent automatically)
export type TrelloSendResult = {
    connected: boolean;
    // board_failed: the meeting's board could not be created or checked (error says why)
    status: "sent" | "not_configured" | "not_connected" | "no_list" | "board_failed";
    sentCount: number;
    failedCount: number;
    boardName: string | null;
    boardUrl: string | null;
    listName: string | null;
    error: string | null;
};

// The emails of a review (sent in the background after the response)
export type NotifySummary = {
    // queued: being sent · none: nobody to email · disabled: turned off in Settings · not_configured: no SMTP server
    status: "queued" | "none" | "disabled" | "not_configured";
    recipients: number; // distinct people emailed
    missingEmail: string[]; // assignees with no email in the participants
};

// POST /meetings/:id/review
export type ReviewResult = MeetingResults & { trello: TrelloSendResult; notifications: NotifySummary };

// GET / PATCH /users/me/settings
export type UserSettings = { emailAssignees: boolean };

// GET /trello/recent: the last tasks sent, newest first
export type TrelloRecent = {
    connected: boolean;
    sentCount: number; // all the tasks sent to Trello
    tasks: {
        id: string;
        title: string;
        meetingId: string;
        meetingTitle: string;
        sentToTrelloAt: string;
        trelloCardUrl: string | null;
    }[];
};

// ===== Workspaces (backend/src/modules/workspaces) =====

// Roles are permissions: manager "Project manager" (everything), member "Member" (reads, status of own tasks),
// viewer "Viewer" (read-only). Job titles are separate and give no permission.
export type WorkspaceRole = "manager" | "member" | "viewer";

// GET /workspaces: one of my workspaces, with my role
export type Workspace = { id: string; name: string; role: WorkspaceRole; createdAt: string };

// GET /workspaces/:id/members
export type WorkspaceMember = {
    userId: string;
    firstName: string | null;
    lastName: string | null;
    name: string; // "First Last", else the email
    email: string;
    jobTitle: string | null;
    role: WorkspaceRole;
    joinedAt: string;
};

// POST /workspaces/:id/invites
export type CreatedInvite = {
    url: string;
    expiresAt: string;
    role: WorkspaceRole;
    email: string | null;
    emailStatus: "sent" | "failed" | "not_configured" | "none";
};

// GET /invites/:token (public)
export type InviteInfo = {
    workspaceName: string;
    inviterName: string;
    role: WorkspaceRole;
    status: "valid" | "expired" | "used";
    expiresAt: string;
};

// POST /invites/:token/accept
export type AcceptedInvite = { workspaceId: string; workspaceName: string; role: WorkspaceRole; alreadyMember: boolean };

// GET / PATCH /users/me
export type UserProfile = User & {
    name: string; // "First Last", else the email
    jobTitle: string | null;
    googleSignIn: boolean; // the email is managed by Google
};

// GET /notifications: the bell of the top bar (active workspace, 10 latest)
export type AppNotification = {
    id: string;
    type: "meeting_ready" | "task_assigned" | "workspace_joined";
    title: string;
    link: string | null; // e.g. /meetings/<id>/review
    read: boolean;
    createdAt: string;
};

export type NotificationFeed = { unreadCount: number; items: AppNotification[] };
