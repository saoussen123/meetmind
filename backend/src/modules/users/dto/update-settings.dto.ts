import { IsBoolean, IsOptional } from 'class-validator';

// PATCH /users/me/settings: only the fields sent are changed
export class UpdateSettingsDto {
  @IsOptional()
  @IsBoolean({ message: 'emailAssignees must be true or false.' })
  emailAssignees?: boolean;
}
