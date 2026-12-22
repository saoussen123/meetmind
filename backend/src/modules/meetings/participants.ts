// A meeting participant: a name, and an email to notify them (optional)
export type Participant = { name: string; email?: string };

export const PARTICIPANT_NAME_MAX_LENGTH = 200;
export const EMAIL_MAX_LENGTH = 254;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function looksLikeEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

const titleCase = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

// "saoussen.mraihi@example.com" → "Saoussen Mraihi"; null when the local part has no usable word
export function nameFromEmail(email: string): string | null {
  const words = email
    .trim()
    .split('@')[0]
    .replace(/[0-9]+/g, ' ')
    .split(/[._\-+\s]+/)
    .filter((word) => word.length >= 2)
    .map(titleCase);
  return words.length > 0 ? words.join(' ') : null;
}

// The old format (and still accepted by the API): a plain name, or an email
export function participantFromString(value: string): Participant | null {
  const text = value.trim();
  if (!text) return null;
  if (looksLikeEmail(text)) {
    return { name: nameFromEmail(text) ?? text, email: text.toLowerCase() };
  }
  return { name: text };
}

// Lower case, no accents, single spaces: "  Férièl  AOUIDA " → "feriel aouida"
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

const firstWord = (normalized: string) => normalized.split(' ')[0];

// The participant a task's assignee refers to: same name (case, accents and spaces ignored),
// same email, else the same first name ("Saoussen" ↔ "Saoussen Mraihi"), only if one participant has it.
export function matchParticipant(
  assignee: string | null | undefined,
  participants: Participant[],
): Participant | null {
  const wanted = normalizeName(assignee ?? '');
  if (!wanted) return null;

  const exact = participants.find(
    (p) =>
      normalizeName(p.name) === wanted ||
      (p.email !== undefined && p.email.toLowerCase() === wanted),
  );
  if (exact) return exact;

  const wantedFirst = firstWord(
    looksLikeEmail(wanted)
      ? normalizeName(nameFromEmail(wanted) ?? '')
      : wanted,
  );
  if (!wantedFirst) return null;
  const byFirstName = participants.filter(
    (p) => firstWord(normalizeName(p.name)) === wantedFirst,
  );
  return byFirstName.length === 1 ? byFirstName[0] : null;
}

// Whatever was stored or sent (strings, objects) → participants; null for an entry that is neither
export function toParticipant(value: unknown): Participant | null {
  if (typeof value === 'string') return participantFromString(value);
  if (value && typeof value === 'object' && 'name' in value) {
    const { name, email } = value as { name: unknown; email?: unknown };
    if (typeof name !== 'string' || !name.trim()) return null;
    const cleanEmail =
      typeof email === 'string' && email.trim()
        ? email.trim().toLowerCase()
        : undefined;
    return cleanEmail
      ? { name: name.trim(), email: cleanEmail }
      : { name: name.trim() };
  }
  return null;
}
