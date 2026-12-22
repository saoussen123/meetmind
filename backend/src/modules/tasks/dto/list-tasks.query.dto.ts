import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { trim } from '../../meetings/dto/meeting-fields';
import { APPROVED_TASK_STATUSES } from '../task.entity';
import type { ApprovedTaskStatus } from '../task.entity';

// GET /tasks?status=todo&assignee=Adam&meetingId=…&search=mockups&overdue=true&mine=true (all optional)
export class ListTasksQueryDto {
  @IsOptional()
  @IsIn(APPROVED_TASK_STATUSES, {
    message: `The status must be one of: ${APPROVED_TASK_STATUSES.join(', ')}.`,
  })
  status?: ApprovedTaskStatus;

  // A name or an email (case ignored); "unassigned" = no assignee at all
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(254)
  assignee?: string;

  @IsOptional()
  @IsUUID('4', { message: 'meetingId must be a valid id.' })
  meetingId?: string;

  // Part of the title (case ignored)
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  search?: string;

  // Query strings are text: "true" / "false"
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'overdue must be true or false.' })
  overdue?: boolean;

  // "My tasks": only the tasks assigned to the current user
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'mine must be true or false.' })
  mine?: boolean;
}
