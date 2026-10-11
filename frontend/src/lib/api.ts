import { getToken } from "@/lib/auth";
import type { ApiMeeting, AuthResponse, User } from "@/types";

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

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        throw new ApiError(errorMessage(data), response.status);
    }
    return data as T;
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

// Sends the JWT (the saved one by default) as "Authorization: Bearer <token>"
export function apiGet<T>(path: string, token: string | null = getToken()): Promise<T> {
    return request<T>(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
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
