import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trim, trimOrNull } from '../../meetings/dto/meeting-fields';
import { APPROVED_TASK_STATUSES } from '../task.entity';
import type { ApprovedTaskStatus } from '../task.entity';

const DATE_MESSAGE = 'The due date must be a valid date (YYYY-MM-DD).';
const sent = (_: object, value: unknown) => value !== undefined;

// PATCH /tasks/:id: only the fields sent change; null (or "") clears the assignee or the date.
// The title and the status cannot be cleared.
export class UpdateTaskDto {
  @ValidateIf(sent)
  @IsIn(APPROVED_TASK_STATUSES, {
    message: `The status must be one of: ${APPROVED_TASK_STATUSES.join(', ')}.`,
  })
  status?: ApprovedTaskStatus;

  // Listed bottom-up: the first message is "A task needs a title." for null or ""
  @ValidateIf(sent)
  @Transform(trim)
  @MaxLength(300, { message: 'The title must be at most 300 characters.' })
  @IsNotEmpty({ message: 'A task needs a title.' })
  @IsString({ message: 'A task needs a title.' })
  title?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(200, { message: 'The assignee must be at most 200 characters.' })
  assigneeName?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(254)
  assigneeEmail?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  dueDate?: string | null;
}
