import { getToken } from "@/lib/auth";
import type { ApiMeeting, AuthResponse, DashboardSummary, MeetingInput, TranscriptSegment, User } from "@/types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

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

// The JWT (the saved one by default) as "Authorization: Bearer <token>"
function authHeaders(token: string | null = getToken()): Record<string, string> {
    return token ? { Authorization: `Bearer ${token}` } : {};
}

// no-store: the lists and counts always reflect the latest changes (e.g. a recording that just stopped)
export function apiGet<T>(path: string, token: string | null = getToken()): Promise<T> {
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

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
    });
}

export function apiDelete(path: string): Promise<void> {
    return request<void>(path, { method: "DELETE", headers: authHeaders() });
}

export function login(email: string, password: string): Promise<AuthResponse> {
    return apiPost<AuthResponse>("/auth/login", { email, password });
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

// Counts and short lists of the user's meetings for /dashboard and the sidebar badge
export function getDashboardSummary(): Promise<DashboardSummary> {
    return apiGet<DashboardSummary>("/dashboard/summary");
}
