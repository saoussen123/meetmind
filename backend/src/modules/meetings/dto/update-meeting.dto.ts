import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { MEETING_LANGUAGES, MEETING_STATUSES } from '../meeting.entity';
import type { MeetingLanguage, MeetingStatus } from '../meeting.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateMeetingDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a meeting title.' })
  @MaxLength(200, { message: 'The title must be at most 200 characters.' })
  title?: string;

  @IsOptional()
  @IsIn(MEETING_STATUSES, {
    message: `The status must be one of: ${MEETING_STATUSES.join(', ')}.`,
  })
  status?: MeetingStatus;

  @IsOptional()
  @IsIn(MEETING_LANGUAGES, {
    message: `The language must be one of: ${MEETING_LANGUAGES.join(', ')}.`,
  })
  language?: MeetingLanguage;
}
