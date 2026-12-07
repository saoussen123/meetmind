import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MeetingDetailsDto, trim } from './meeting-fields';

// A new meeting always starts as a draft (see MeetingsService.create).
// language (English when omitted), meetingDate and participants come from MeetingDetailsDto.
export class CreateMeetingDto extends MeetingDetailsDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a meeting title.' })
  @MaxLength(200, { message: 'The title must be at most 200 characters.' })
  title: string;
}
