import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength } from 'class-validator';
import { trim } from '../../meetings/dto/meeting-fields';

const TRELLO_ID = /^[0-9a-f]{24}$/i;

// PATCH /trello/target: where approved tasks become cards.
// The names are only a fallback: the saved names come from Trello.
export class TrelloTargetDto {
  @Matches(TRELLO_ID, { message: 'Choose a Trello board.' })
  boardId: string;

  @Transform(trim)
  @IsString()
  @MaxLength(200)
  boardName: string;

  @Matches(TRELLO_ID, { message: 'Choose a Trello list.' })
  listId: string;

  @Transform(trim)
  @IsString()
  @MaxLength(200)
  listName: string;
}
