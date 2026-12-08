import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { MEETING_LANGUAGES } from '../meeting.entity';
import type { MeetingLanguage } from '../meeting.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// A new meeting always starts as a draft (see MeetingsService.create)
export class CreateMeetingDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a meeting title.' })
  @MaxLength(200, { message: 'The title must be at most 200 characters.' })
  title: string;

  // English when omitted
  @IsOptional()
  @IsIn(MEETING_LANGUAGES, {
    message: `The language must be one of: ${MEETING_LANGUAGES.join(', ')}.`,
  })
  language?: MeetingLanguage;
}
