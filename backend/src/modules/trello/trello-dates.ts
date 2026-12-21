import { DEFAULT_DUE_TIME, DEFAULT_TIMEZONE } from './trello.constants';

// Offset of a time zone at an instant, in ms (Africa/Tunis → +3 600 000)
function zoneOffset(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(instant / 1000) * 1000;
}

// A wall-clock time in a time zone → the UTC instant (handles DST: the offset is re-read at the result)
export function zonedTimeToUtc(
  date: string, // YYYY-MM-DD
  time: string, // HH:mm or HH:mm:ss
  timeZone: string,
): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute, second = 0] = time.split(':').map(Number);
  const wallClock = Date.UTC(year, month - 1, day, hour, minute, second);
  const first = wallClock - zoneOffset(wallClock, timeZone);
  return new Date(wallClock - zoneOffset(first, timeZone));
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)$/;

// Trello's "due" (ISO UTC). A date alone is due at 09:00 in DEFAULT_TIMEZONE;
// a time without offset is read in that zone; an ISO string with an offset or Z is kept.
export function dueToIso(due: string, timeZone = DEFAULT_TIMEZONE): string {
  if (DATE_ONLY.test(due)) {
    return zonedTimeToUtc(due, DEFAULT_DUE_TIME, timeZone).toISOString();
  }
  const local = DATE_TIME.exec(due);
  if (local) {
    return zonedTimeToUtc(local[1], local[2], timeZone).toISOString();
  }
  return new Date(due).toISOString();
}
