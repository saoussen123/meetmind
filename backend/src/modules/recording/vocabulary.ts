import type { AuthUser } from '../auth/auth.service';

// Speechmatics additional_vocab: names it would otherwise misspell (built by the ai-service)
export const VOCABULARY_MAX_ENTRIES = 100;
export const VOCABULARY_MAX_LENGTH = 100;

const titleCase = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

// A participant is a name ("Feriel Aouida") or an email: "saoussen.mraihi@x.com" → "Saoussen Mraihi"
export function participantName(participant: string): string | null {
  const value = participant.trim();
  if (!value.includes('@')) return value || null;
  const words = value
    .split('@')[0]
    .replace(/[0-9]+/g, ' ')
    .split(/[._\-+\s]+/)
    .filter((word) => word.length >= 2)
    .map(titleCase);
  return words.length > 0 ? words.join(' ') : null;
}

// The meeting's participants and the user's own name, each full name and each word of it, without duplicates
export function transcriptionVocabulary(
  participants: string[],
  user: Pick<AuthUser, 'firstName' | 'lastName'>,
): string[] {
  const names = [
    ...participants.map(participantName),
    [user.firstName, user.lastName].filter(Boolean).join(' '),
  ];

  const seen = new Set<string>();
  const vocabulary: string[] = [];
  const add = (entry: string) => {
    const value = entry.trim().replace(/\s+/g, ' ');
    const key = value.toLowerCase();
    if (value.length < 2 || value.length > VOCABULARY_MAX_LENGTH) return;
    if (seen.has(key) || vocabulary.length >= VOCABULARY_MAX_ENTRIES) return;
    seen.add(key);
    vocabulary.push(value);
  };

  for (const name of names) {
    if (!name) continue;
    add(name);
    // "Saoussen Mraihi" is also said "Saoussen" alone
    for (const word of name.split(/\s+/)) add(word);
  }
  return vocabulary;
}
