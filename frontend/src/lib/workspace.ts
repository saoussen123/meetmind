// The active workspace is kept in a cookie (not localStorage) and sent as X-Workspace-Id on every API call
const COOKIE = "meetmind_workspace";
const ONE_YEAR = 60 * 60 * 24 * 365;

export function getActiveWorkspaceId(): string | null {
    if (typeof document === "undefined") return null;
    const match = document.cookie.split("; ").find((part) => part.startsWith(`${COOKIE}=`));
    return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) || null : null;
}

export function setActiveWorkspaceId(id: string): void {
    document.cookie = `${COOKIE}=${encodeURIComponent(id)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`;
}

export function clearActiveWorkspaceId(): void {
    if (typeof document === "undefined") return;
    document.cookie = `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

// "Saoussen's workspace" → "SW" · "MeetMind" → "ME"
export function workspaceInitials(name: string): string {
    const words = name
        .replace(/'s\b/gi, "")
        .split(/\s+/)
        .filter((word) => /[\p{L}\p{N}]/u.test(word));
    if (words.length === 0) return "?";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}

// Where to come back after signing in (?next=/invite/…): only a path of this site
export function safeNextPath(next: string | null | undefined): string | null {
    if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
    return next;
}

// ?next= of the current URL (login / register opened from an invite link), read on the client
export function nextFromUrl(): string | null {
    if (typeof window === "undefined") return null;
    return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}

// Google sign-in leaves the site: the page to come back to is kept in a short-lived cookie
const NEXT_COOKIE = "meetmind_next";

export function rememberNextPath(next: string | null): void {
    const safe = safeNextPath(next);
    if (safe) document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(safe)}; Path=/; Max-Age=600; SameSite=Lax`;
}

export function takeNextPath(): string | null {
    const match = document.cookie.split("; ").find((part) => part.startsWith(`${NEXT_COOKIE}=`));
    document.cookie = `${NEXT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    return match ? safeNextPath(decodeURIComponent(match.slice(NEXT_COOKIE.length + 1))) : null;
}

// "Workspace settings" in the header menu, clicked while already on /settings: the Workspace card is
// highlighted briefly. The request waits here when the card is not mounted yet (another tab was open).
const HIGHLIGHT_EVENT = "meetmind:highlight-workspace-card";
let highlightPending = false;

export function requestWorkspaceCardHighlight(): void {
    highlightPending = true;
    window.dispatchEvent(new Event(HIGHLIGHT_EVENT));
}

// true once per request (the card that shows the highlight consumes it)
export function takeWorkspaceCardHighlight(): boolean {
    const pending = highlightPending;
    highlightPending = false;
    return pending;
}

export function onWorkspaceCardHighlight(listener: () => void): () => void {
    window.addEventListener(HIGHLIGHT_EVENT, listener);
    return () => window.removeEventListener(HIGHLIGHT_EVENT, listener);
}
