import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trim, trimOrNull } from '../../meetings/dto/meeting-fields';
import { JOB_TITLE_MAX_LENGTH } from '../../workspaces/roles';

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 60;

// PATCH /users/me: only the fields sent change. Always the caller's own account (no user id is accepted).
export class UpdateProfileDto {
  // "First Last": the first word becomes the first name, the rest the last name.
  // Optional, but when sent it cannot be empty (null and "" are refused).
  @ValidateIf((o: UpdateProfileDto) => o.name !== undefined)
  @Transform(trim)
  @IsString({ message: 'The name must be text.' })
  @Length(NAME_MIN_LENGTH, NAME_MAX_LENGTH, {
    message: `The name must be ${NAME_MIN_LENGTH} to ${NAME_MAX_LENGTH} characters.`,
  })
  name?: string;

  // "" or null clears the job title. It is only shown, it gives no permission.
  @IsOptional()
  @Transform(trimOrNull)
  @IsString({ message: 'The job title must be text.' })
  @MaxLength(JOB_TITLE_MAX_LENGTH, {
    message: `The job title must be at most ${JOB_TITLE_MAX_LENGTH} characters.`,
  })
  jobTitle?: string | null;
}
