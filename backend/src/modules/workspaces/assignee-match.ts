import { matchParticipant } from '../meetings/participants';

export type DirectoryEntry = { userId: string; name: string; email: string };

// The workspace member a task's assignee refers to (tasks.assigneeUserId), with the participant
// matching rules: same email first, then the same name (case, accents and spaces ignored), then the
// same first name when only one member has it. null when nobody matches.
export function matchMember(
  assigneeName: string | null | undefined,
  assigneeEmail: string | null | undefined,
  directory: DirectoryEntry[],
): string | null {
  const email = assigneeEmail?.trim().toLowerCase();
  if (email) {
    const byEmail = directory.find((m) => m.email.toLowerCase() === email);
    if (byEmail) return byEmail.userId;
  }
  const participants = directory.map((m) => ({
    name: m.name,
    email: m.email.toLowerCase(),
  }));
  const match = matchParticipant(assigneeName, participants);
  if (!match) return null;
  return (
    directory.find((m) => m.email.toLowerCase() === match.email)?.userId ?? null
  );
}
