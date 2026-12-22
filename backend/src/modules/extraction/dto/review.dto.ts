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
import { BOARD_NAME_MESSAGES } from '../../trello/dto/create-trello-board.dto';
import { TrelloTargetDto } from '../../trello/dto/trello-target.dto';
import { BOARD_NAME_MAX_LENGTH } from '../../trello/trello.constants';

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

  // Trello, only for this meeting (the user's default board is not changed).
  // newBoardName wins over trelloTarget; without both, the default board is used.
  @IsOptional()
  @ValidateNested()
  @Type(() => TrelloTargetDto)
  trelloTarget?: TrelloTargetDto;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: BOARD_NAME_MESSAGES.empty })
  @IsNotEmpty({ message: BOARD_NAME_MESSAGES.empty })
  @MaxLength(BOARD_NAME_MAX_LENGTH, { message: BOARD_NAME_MESSAGES.tooLong })
  newBoardName?: string;
}
