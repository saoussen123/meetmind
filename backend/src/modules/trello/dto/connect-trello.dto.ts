import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { trim } from '../../meetings/dto/meeting-fields';

// POST /trello/connect: the token Trello put in /settings/trello/callback#token=…
export class ConnectTrelloDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'The Trello token is missing.' })
  @MaxLength(256)
  @Matches(/^[A-Za-z0-9]+$/, { message: 'The Trello token is invalid.' })
  token: string;
}
