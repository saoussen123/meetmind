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

// All dates of the UI are in English (en-US)
const LOCALE = "en-US";

// "Mon, Dec 28, 2026"
export function formatFullDate(value: string): string {
    return parseDate(value).toLocaleDateString(LOCALE, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

// "Oct 9"
export function formatShortDate(value: string): string {
    return parseDate(value).toLocaleDateString(LOCALE, { month: "short", day: "numeric" });
}

// "Today, 10:30 AM" · "Yesterday, 3:00 PM" · "Oct 9, 2:00 PM" · a date without time ("2026-10-09"): "Oct 9"
export function formatRelativeDateTime(value: string, now = new Date()): string {
    const days = daysFromToday(value, now);
    const day = days === 0 ? "Today" : days === -1 ? "Yesterday" : formatShortDate(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return day;
    const time = parseDate(value).toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit" });
    return `${day}, ${time}`;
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
