// Time zone of the meetings: relative dates ("Friday") and due times are read in it
export const DEFAULT_TIMEZONE = 'Africa/Tunis';

// "YYYY-MM-DD" in the server's time zone (toISOString would give the UTC day)
export function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "YYYY-MM-DD" of an instant in a time zone (en-CA formats as YYYY-MM-DD)
export function zonedDay(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

// The day relative due dates are resolved from: the day the meeting was recorded
export function meetingReferenceDay(meeting: {
  startedAt: Date | null;
  createdAt: Date;
}): string {
  return zonedDay(meeting.startedAt ?? meeting.createdAt);
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function isRealDay(day: string): boolean {
  const match = ISO_DAY.exec(day);
  if (!match) return false;
  const [year, month, date] = match.slice(1).map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, date));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === date
  );
}

// A due date the AI most likely got wrong (e.g. the wrong year): not a real YYYY-MM-DD day,
// before the meeting or more than a year after it. Returns the reason, or null when the date is plausible.
export function implausibleDueDate(
  due: string,
  referenceDay: string,
): string | null {
  if (!isRealDay(due)) return 'not a YYYY-MM-DD date';
  if (due < referenceDay) return `before the meeting date ${referenceDay}`;
  const [year, rest] = [
    Number(referenceDay.slice(0, 4)),
    referenceDay.slice(4),
  ];
  // Compared as strings: a 29 Feb reference allows up to 28 Feb of the next year
  if (due > `${year + 1}${rest}`) {
    return `more than a year after the meeting date ${referenceDay}`;
  }
  return null;
}
