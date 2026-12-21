import type { AuthUser } from '../auth/auth.service';
import { nameFromEmail, type Participant } from '../meetings/participants';

// Speechmatics additional_vocab: names it would otherwise misspell (built by the ai-service)
export const VOCABULARY_MAX_ENTRIES = 100;
export const VOCABULARY_MAX_LENGTH = 100;

// A participant's spoken name ("Feriel Aouida"); a name typed as an email: "saoussen.mraihi@example.com" → "Saoussen Mraihi"
export function participantName(participant: Participant): string | null {
  const value = participant.name.trim();
  if (!value.includes('@')) return value || null;
  return nameFromEmail(value);
}

// The meeting's participants and the user's own name, each full name and each word of it, without duplicates
export function transcriptionVocabulary(
  participants: Participant[],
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
