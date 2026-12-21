import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { trim, trimOrNull } from '../../meetings/dto/meeting-fields';

export const REVIEW_ACTIONS = ['approve', 'edit', 'reject'] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

// One proposed task: the action, and with "edit" the fields that change
export class ReviewTaskDto {
  @IsUUID('4', { message: 'Each reviewed task needs a valid id.' })
  id: string;

  @IsIn(REVIEW_ACTIONS, {
    message: `The action must be one of: ${REVIEW_ACTIONS.join(', ')}.`,
  })
  action: ReviewAction;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'A task needs a title.' })
  @MaxLength(300, { message: 'The title must be at most 300 characters.' })
  title?: string;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(200, { message: 'The assignee must be at most 200 characters.' })
  assigneeName?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(254)
  assigneeEmail?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'The due date must be a valid date (YYYY-MM-DD).',
  })
  dueDate?: string | null;
}

export class ReviewDto {
  @IsArray({ message: 'tasks must be a list.' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReviewTaskDto)
  tasks: ReviewTaskDto[];
}
