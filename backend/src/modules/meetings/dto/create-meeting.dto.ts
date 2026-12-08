import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// A new meeting always starts as a draft (see MeetingsService.create)
export class CreateMeetingDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a meeting title.' })
  @MaxLength(200, { message: 'The title must be at most 200 characters.' })
  title: string;
}
