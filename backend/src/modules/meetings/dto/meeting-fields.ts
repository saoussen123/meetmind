import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { MEETING_LANGUAGES } from '../meeting.entity';
import type { MeetingLanguage } from '../meeting.entity';

export const MAX_PARTICIPANTS = 50;
export const MAX_PARTICIPANT_LENGTH = 200;

export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// "" (an emptied field) becomes null: it clears the value
export const trimOrNull = ({ value }: { value: unknown }) => {
  const trimmed = trim({ value });
  return trimmed === '' ? null : trimmed;
};

// Trims each name / email, drops the empty ones and the duplicates (order kept).
// Anything that is not an array is left as is so the validators reject it.
export const cleanParticipants = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.map((p: unknown) => (typeof p === 'string' ? p.trim() : p)),
        ),
      ].filter((p) => p !== '')
    : value;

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

  // Names or emails
  @IsOptional()
  @Transform(cleanParticipants)
  @IsArray({ message: 'Participants must be a list.' })
  @ArrayMaxSize(MAX_PARTICIPANTS, {
    message: `At most ${MAX_PARTICIPANTS} participants.`,
  })
  @IsString({ each: true, message: 'Each participant must be a text.' })
  @MaxLength(MAX_PARTICIPANT_LENGTH, {
    each: true,
    message: `Each participant must be at most ${MAX_PARTICIPANT_LENGTH} characters.`,
  })
  participants?: string[];
}
