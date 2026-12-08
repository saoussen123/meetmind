import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MeetingDetailsDto, trim } from './meeting-fields';

// Only the fields sent are changed; meetingDate: null clears the date.
// The status is not editable here: it follows the recording and the review
// (an unknown field such as "status" is stripped by the global ValidationPipe).
// The language can only change while the meeting is a draft (MeetingsService.update).
export class UpdateMeetingDto extends MeetingDetailsDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a meeting title.' })
  @MaxLength(200, { message: 'The title must be at most 200 characters.' })
  title?: string;
}
