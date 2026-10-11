// Date helpers shared by the meetings table and the dashboard

const DAY_MS = 24 * 60 * 60 * 1000;

// "2026-10-10" is read as a local date (new Date() would read it as UTC midnight)
function parseDate(value: string): Date {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split("-").map(Number);
        return new Date(year, month - 1, day);
    }
    return new Date(value);
}

function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// Negative when the date is in the past: -1 = yesterday, 0 = today, 2 = in two days
export function daysFromToday(value: string, now = new Date()): number {
    return Math.round((startOfDay(parseDate(value)).getTime() - startOfDay(now).getTime()) / DAY_MS);
}

// "08/10/2026"
export function formatNumericDate(value: string): string {
    return parseDate(value).toLocaleDateString("en-GB");
}

// "Oct 9"
export function formatShortDate(value: string): string {
    return parseDate(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// { day: "10", month: "Oct" } for the deadline date tiles
export function dayAndMonth(value: string): { day: string; month: string } {
    const date = parseDate(value);
    return { day: String(date.getDate()), month: date.toLocaleDateString("en-US", { month: "short" }) };
}

// "Today, 10:30" · "Yesterday, 15:00" · "Oct 9, 14:00"
export function formatRelativeDateTime(value: string, now = new Date()): string {
    const time = parseDate(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const days = daysFromToday(value, now);
    const day = days === 0 ? "Today" : days === -1 ? "Yesterday" : formatShortDate(value);
    return `${day}, ${time}`;
}

// "just now" · "25 minutes ago" · "3 hours ago" · "2 days ago"
export function timeAgo(value: string, now = new Date()): string {
    const minutes = Math.max(0, Math.floor((now.getTime() - parseDate(value).getTime()) / 60000));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${plural(minutes, "minute")} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${plural(hours, "hour")} ago`;
    return `${plural(Math.floor(hours / 24), "day")} ago`;
}

export function greeting(now = new Date()): string {
    const hour = now.getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

export function plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}
