import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { MEETING_LANGUAGES } from '../meeting.entity';
import type { MeetingLanguage } from '../meeting.entity';
import {
  EMAIL_MAX_LENGTH,
  normalizeName,
  PARTICIPANT_NAME_MAX_LENGTH,
  toParticipant,
} from '../participants';

export const MAX_PARTICIPANTS = 50;
export const MAX_PARTICIPANT_LENGTH = PARTICIPANT_NAME_MAX_LENGTH;

export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// "" (an emptied field) becomes null: it clears the value
export const trimOrNull = ({ value }: { value: unknown }) => {
  const trimmed = trim({ value });
  return trimmed === '' ? null : trimmed;
};

// One participant: a name and an optional email
export class ParticipantDto {
  @IsString({ message: 'Each participant needs a name.' })
  @IsNotEmpty({ message: 'Each participant needs a name.' })
  @MaxLength(PARTICIPANT_NAME_MAX_LENGTH, {
    message: `Each participant name must be at most ${PARTICIPANT_NAME_MAX_LENGTH} characters.`,
  })
  name: string;

  @IsOptional()
  @IsEmail({}, { message: 'Each participant email must be a valid email.' })
  @MaxLength(EMAIL_MAX_LENGTH)
  email?: string;
}

// Accepts { name, email? } objects and, as before, plain strings (a name or an email):
// trims them, drops the empty ones and the duplicates (order kept).
// An entry that is neither, or anything that is not an array, is left as is so the validators reject it.
export const cleanParticipants = ({ value }: { value: unknown }) => {
  if (!Array.isArray(value)) return value;
  const seen = new Set<string>();
  const cleaned: unknown[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry === 'string' && !entry.trim()) continue;
    const participant = toParticipant(entry);
    if (!participant) {
      cleaned.push(entry);
      continue;
    }
    const key = `${normalizeName(participant.name)}|${participant.email ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(Object.assign(new ParticipantDto(), participant));
  }
  return cleaned;
};

const DATE_MESSAGE = 'The date must be a valid date (YYYY-MM-DD).';

// The optional fields shared by CreateMeetingDto and UpdateMeetingDto
export class MeetingDetailsDto {
  @IsOptional()
  @IsIn(MEETING_LANGUAGES, {
    message: `The language must be one of: ${MEETING_LANGUAGES.join(', ')}.`,
  })
  language?: MeetingLanguage;

  // Planned day, "YYYY-MM-DD"; null = no date
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  meetingDate?: string | null;

  // { name, email? }; a plain string (name or email) is still accepted
  @IsOptional()
  @Transform(cleanParticipants)
  @IsArray({ message: 'Participants must be a list.' })
  @ArrayMaxSize(MAX_PARTICIPANTS, {
    message: `At most ${MAX_PARTICIPANTS} participants.`,
  })
  @ValidateNested({ each: true })
  participants?: ParticipantDto[];
}
