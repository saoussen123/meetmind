import type { AuthResponse, User } from "@/types";
import { clearActiveWorkspaceId } from "@/lib/workspace";

const TOKEN_KEY = "meetmind_token";
const USER_KEY = "meetmind_user";

// Called after register/login: keeps the JWT for the next API calls
export function saveSession({ accessToken, user }: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, accessToken);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): User | null {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
}

// After a profile change: the stored user follows (read again on the next visit)
export function updateStoredUser(user: User) {
    if (localStorage.getItem(USER_KEY) !== null) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    clearActiveWorkspaceId();
}

export function logout() {
    clearSession();
    // Full page load on purpose: drops every in-memory state of the logged-in user
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
}
