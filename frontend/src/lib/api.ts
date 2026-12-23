import { getToken } from "@/lib/auth";
import { getActiveWorkspaceId } from "@/lib/workspace";
import type {
    AcceptedInvite,
    ApiMeeting,
    NotificationFeed,
    CreatedInvite,
    InviteInfo,
    UserProfile,
    Workspace,
    WorkspaceMember,
    WorkspaceRole,
    ApiTask,
    AuthResponse,
    DashboardSummary,
    MeetingInput,
    MeetingResults,
    ReviewResult,
    TaskFilters,
    TaskReview,
    TasksSummary,
    TaskUpdate,
    TranscriptSegment,
    CreatedBoard,
    TrelloBoard,
    TrelloList,
    TrelloRecent,
    TrelloReviewChoice,
    TrelloStatus,
    TrelloTarget,
    User,
    UserSettings,
} from "@/types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export class ApiError extends Error {
    constructor(
        message: string,
        public readonly status: number,
    ) {
        super(message);
    }
}

// NestJS errors look like { message: string | string[], statusCode }
function errorMessage(data: unknown): string {
    const message = (data as { message?: unknown } | null)?.message;
    if (Array.isArray(message) && typeof message[0] === "string") return message[0];
    if (typeof message === "string") return message;
    return "Something went wrong. Please try again.";
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await fetch(API_URL + path, init);
    } catch {
        throw new ApiError("Unable to reach the server.", 0);
    }

    // 204 No Content (DELETE) has no body: json() fails and data stays null
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        throw new ApiError(errorMessage(data), response.status);
    }
    return data as T;
}

// The JWT (the saved one by default) as "Authorization: Bearer <token>", and the active workspace
// (cookie) as X-Workspace-Id: the backend scopes every meeting, task and count to it
function authHeaders(token: string | null = getToken()): Record<string, string> {
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    const workspaceId = getActiveWorkspaceId();
    if (workspaceId) headers["X-Workspace-Id"] = workspaceId;
    return headers;
}

// no-store: the lists and counts always reflect the latest changes (e.g. a recording that just stopped)
function apiGet<T>(path: string, token: string | null = getToken()): Promise<T> {
    return request<T>(path, { headers: authHeaders(token), cache: "no-store" });
}

// apiPost is also used before login (register, login): it sends the token only when there is one
export function apiPost<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
    });
}

function apiPatch<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
    });
}

function apiDelete(path: string): Promise<void> {
    return request<void>(path, { method: "DELETE", headers: authHeaders() });
}

export function login(email: string, password: string): Promise<AuthResponse> {
    return apiPost<AuthResponse>("/auth/login", { email, password });
}

// Public: which sign-in methods the backend can offer (the Google button is hidden otherwise)
export function getAuthProviders(): Promise<{ google: boolean }> {
    return apiGet<{ google: boolean }>("/auth/providers", null);
}

// Starts Google sign-in on the backend. From an invite page (next = /invite/<token>) the token goes
// along: the backend keeps it through Google's redirect and sends the user back to the invite.
export function googleSignInUrl(next: string | null): string {
    const invite = next?.match(/^\/invite\/([A-Za-z0-9_-]{20,64})$/)?.[1];
    return `${API_URL}/auth/google${invite ? `?invite=${invite}` : ""}`;
}

// Pass a token explicitly when it is not saved yet (Google callback)
export function getMe(token?: string): Promise<User> {
    return apiGet<User>("/auth/me", token);
}

// The logged-in user's meetings, newest first
export function getMeetings(): Promise<ApiMeeting[]> {
    return apiGet<ApiMeeting[]>("/meetings");
}

// 404 (ApiError.status) when the meeting does not exist or belongs to someone else
export function getMeeting(id: string): Promise<ApiMeeting> {
    return apiGet<ApiMeeting>(`/meetings/${encodeURIComponent(id)}`);
}

// Created as a draft
export function createMeeting(input: MeetingInput): Promise<ApiMeeting> {
    return apiPost<ApiMeeting>("/meetings", input);
}

// Final segments saved during the recording, in speaking order
export function getTranscript(id: string): Promise<TranscriptSegment[]> {
    return apiGet<TranscriptSegment[]>(`/meetings/${encodeURIComponent(id)}/transcript`);
}

// 400 when the language changes after the recording started
export function updateMeeting(id: string, changes: Partial<MeetingInput>): Promise<ApiMeeting> {
    return apiPatch<ApiMeeting>(`/meetings/${encodeURIComponent(id)}`, changes);
}

// Its transcript is deleted too · 409 while the meeting is being recorded
export function deleteMeeting(id: string): Promise<void> {
    return apiDelete(`/meetings/${encodeURIComponent(id)}`);
}

// Summary, decisions and tasks extracted by the AI
export function getMeetingResults(id: string): Promise<MeetingResults> {
    return apiGet<MeetingResults>(`/meetings/${encodeURIComponent(id)}/results`);
}

// Runs (or re-runs) the extraction in the background: the meeting is "processing" until it ends
export function runExtraction(id: string): Promise<ApiMeeting> {
    return apiPost<ApiMeeting>(`/meetings/${encodeURIComponent(id)}/extract`, {});
}

// One action per proposed task; the meeting is "done" afterwards and the approved tasks go to Trello
// trello: a list or a new board only for this meeting; without it, the default board is used
export function submitReview(id: string, tasks: TaskReview[], trello: TrelloReviewChoice = {}): Promise<ReviewResult> {
    return apiPost<ReviewResult>(`/meetings/${encodeURIComponent(id)}/review`, { tasks, ...trello });
}

// Counts and short lists of the user's meetings for /dashboard and the sidebar badge
export function getDashboardSummary(): Promise<DashboardSummary> {
    return apiGet<DashboardSummary>("/dashboard/summary");
}

// The approved tasks of the user's meetings: overdue first, then by due date (no date last)
export function getTasks(filters: TaskFilters = {}): Promise<ApiTask[]> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== "") params.set(key, String(value));
    }
    const query = params.toString();
    return apiGet<ApiTask[]>(`/tasks${query ? `?${query}` : ""}`);
}

export function getTasksSummary(): Promise<TasksSummary> {
    return apiGet<TasksSummary>("/tasks/summary");
}

// 400 for a task that was not approved (proposed / rejected) or an invalid field
export function updateTask(id: string, changes: TaskUpdate): Promise<ApiTask> {
    return apiPatch<ApiTask>(`/tasks/${encodeURIComponent(id)}`, changes);
}

// ===== Trello (each user connects their own account on /settings) =====

// Trello's authorize page: it comes back to /settings/trello/callback#token=…
export function getTrelloAuthUrl(): Promise<{ url: string }> {
    return apiGet<{ url: string }>("/trello/auth-url");
}

// The token is checked with Trello and stored encrypted by the backend
export function connectTrello(token: string): Promise<TrelloStatus> {
    return apiPost<TrelloStatus>("/trello/connect", { token });
}

export function disconnectTrello(): Promise<void> {
    return apiDelete("/trello/connect");
}

export function getTrelloStatus(): Promise<TrelloStatus> {
    return apiGet<TrelloStatus>("/trello/status");
}

export function getTrelloBoards(): Promise<TrelloBoard[]> {
    return apiGet<TrelloBoard[]>("/trello/boards");
}

export function getTrelloLists(boardId: string): Promise<TrelloList[]> {
    return apiGet<TrelloList[]>(`/trello/boards/${encodeURIComponent(boardId)}/lists`);
}

// Where the approved tasks become cards
export function setTrelloTarget(target: TrelloTarget): Promise<TrelloStatus> {
    return apiPatch<TrelloStatus>("/trello/target", target);
}

// A new board with 5 lists (Backlog → Done); its "To Do" list becomes the default target
export function createTrelloBoard(name: string): Promise<CreatedBoard> {
    return apiPost<CreatedBoard>("/trello/boards", { name });
}

// (Re)sends the email to a task's assignee: the task comes back with notifiedAt or its error
export function notifyTask(id: string): Promise<ApiTask> {
    return apiPost<ApiTask>(`/tasks/${id}/notify`, {});
}

export function getUserSettings(): Promise<UserSettings> {
    return apiGet<UserSettings>("/users/me/settings");
}

export function updateUserSettings(changes: Partial<UserSettings>): Promise<UserSettings> {
    return apiPatch<UserSettings>("/users/me/settings", changes);
}

// Sends (or retries) one approved task: the task comes back with its card URL or its error
export function sendTaskToTrello(id: string): Promise<ApiTask> {
    return apiPost<ApiTask>(`/trello/tasks/${encodeURIComponent(id)}/send`, {});
}

export function getTrelloRecent(limit = 5): Promise<TrelloRecent> {
    return apiGet<TrelloRecent>(`/trello/recent?limit=${limit}`);
}

// ===== Workspaces, members and invites =====

const ws = (id: string) => `/workspaces/${encodeURIComponent(id)}`;

// My workspaces, with my role in each
export function getWorkspaces(): Promise<Workspace[]> {
    return apiGet<Workspace[]>("/workspaces");
}

// I become its project manager
export function createWorkspace(name: string): Promise<Workspace> {
    return apiPost<Workspace>("/workspaces", { name });
}

export function renameWorkspace(id: string, name: string): Promise<Workspace> {
    return apiPatch<Workspace>(ws(id), { name });
}

export function getMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    return apiGet<WorkspaceMember[]>(`${ws(workspaceId)}/members`);
}

// 409 when it would leave the workspace without a project manager
export function updateMemberRole(workspaceId: string, userId: string, role: WorkspaceRole): Promise<WorkspaceMember> {
    return apiPatch<WorkspaceMember>(`${ws(workspaceId)}/members/${encodeURIComponent(userId)}`, { role });
}

// Removes a member (project manager), or myself (leave)
export function removeMember(workspaceId: string, userId: string): Promise<void> {
    return apiDelete(`${ws(workspaceId)}/members/${encodeURIComponent(userId)}`);
}

export function createInvite(workspaceId: string, input: { role: WorkspaceRole; email?: string }): Promise<CreatedInvite> {
    return apiPost<CreatedInvite>(`${ws(workspaceId)}/invites`, input);
}

// Public: works before signing in
export function getInvite(token: string): Promise<InviteInfo> {
    return apiGet<InviteInfo>(`/invites/${encodeURIComponent(token)}`, null);
}

export function acceptInvite(token: string): Promise<AcceptedInvite> {
    return apiPost<AcceptedInvite>(`/invites/${encodeURIComponent(token)}/accept`, {});
}

// ===== My account =====

export function getProfile(): Promise<UserProfile> {
    return apiGet<UserProfile>("/users/me");
}

// Only the fields sent change. name: 2–60 characters, split into first / last name by the API.
export function updateProfile(changes: { name?: string; jobTitle?: string | null }): Promise<UserProfile> {
    return apiPatch<UserProfile>("/users/me", changes);
}

// ===== Notifications (bell) =====

export function getNotifications(): Promise<NotificationFeed> {
    return apiGet<NotificationFeed>("/notifications");
}

export function markAllNotificationsRead(): Promise<void> {
    return apiPost<void>("/notifications/read-all", {});
}
