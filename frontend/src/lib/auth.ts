import type { AuthResponse, User } from "@/types";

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

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}
