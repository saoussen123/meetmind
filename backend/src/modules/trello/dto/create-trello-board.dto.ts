import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trim } from '../../meetings/dto/meeting-fields';
import { BOARD_NAME_MAX_LENGTH } from '../trello.constants';

export const BOARD_NAME_MESSAGES = {
  empty: 'The board needs a name.',
  tooLong: `The board name must be at most ${BOARD_NAME_MAX_LENGTH} characters.`,
} as const;

// POST /trello/boards: a new board with the 5 default lists
export class CreateTrelloBoardDto {
  @Transform(trim)
  @IsString({ message: BOARD_NAME_MESSAGES.empty })
  @IsNotEmpty({ message: BOARD_NAME_MESSAGES.empty })
  @MaxLength(BOARD_NAME_MAX_LENGTH, { message: BOARD_NAME_MESSAGES.tooLong })
  name: string;
}
