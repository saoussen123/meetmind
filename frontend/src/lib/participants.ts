import type { Participant } from "@/types";

export const PARTICIPANT_NAME_MAX = 200;
export const EMAIL_MAX = 254;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
    return EMAIL.test(value.trim());
}

// The problem of one row, or null: an email needs a name and a valid format
export function participantProblem(participant: Participant): string | null {
    const name = participant.name.trim();
    const email = participant.email?.trim() ?? "";
    if (email && !isValidEmail(email)) return "Enter a valid email (e.g. name@example.com).";
    if (email && !name) return "Add a name for this email.";
    return null;
}

// What the forms send: trimmed, empty rows dropped, no empty email. error: the first problem found.
export function prepareParticipants(rows: Participant[]): { participants: Participant[]; error: string | null } {
    const participants: Participant[] = [];
    for (const row of rows) {
        const name = row.name.trim();
        const email = row.email?.trim().toLowerCase() ?? "";
        if (!name && !email) continue;
        const problem = participantProblem(row);
        if (problem) return { participants: [], error: problem };
        participants.push(email ? { name, email } : { name });
    }
    return { participants, error: null };
}

// "Feriel (feriel@example.com), Adam"
export function formatParticipants(participants: Participant[]): string {
    return participants.map((p) => (p.email ? `${p.name} (${p.email})` : p.name)).join(", ");
}
