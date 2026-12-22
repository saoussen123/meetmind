import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trim, trimOrNull } from '../../meetings/dto/meeting-fields';
import { WORKSPACE_NAME_MAX_LENGTH, WORKSPACE_ROLES } from '../roles';
import type { WorkspaceRole } from '../roles';

const NAME_MESSAGE = 'The workspace needs a name.';
const ROLE_MESSAGE = `The role must be one of: ${WORKSPACE_ROLES.join(', ')}.`;

// POST /workspaces and PATCH /workspaces/:workspaceId
export class WorkspaceNameDto {
  @Transform(trim)
  @IsString({ message: NAME_MESSAGE })
  @IsNotEmpty({ message: NAME_MESSAGE })
  @MaxLength(WORKSPACE_NAME_MAX_LENGTH, {
    message: `The workspace name must be at most ${WORKSPACE_NAME_MAX_LENGTH} characters.`,
  })
  name: string;
}

// PATCH /workspaces/:workspaceId/members/:userId
export class UpdateMemberRoleDto {
  @IsIn(WORKSPACE_ROLES, { message: ROLE_MESSAGE })
  role: WorkspaceRole;
}

// POST /workspaces/:workspaceId/invites
export class CreateInviteDto {
  @IsOptional()
  @IsIn(WORKSPACE_ROLES, { message: ROLE_MESSAGE })
  role?: WorkspaceRole;

  // The invite is emailed (when SMTP is configured) and only this email can accept it
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    const trimmed = trimOrNull({ value });
    return typeof trimmed === 'string' ? trimmed.toLowerCase() : trimmed;
  })
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(254)
  email?: string | null;
}
