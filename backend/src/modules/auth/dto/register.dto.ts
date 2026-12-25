import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Same password rules as the chips on the frontend register page
export class RegisterDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  email: string;

  @IsString()
  @MinLength(8, { message: 'The password must be at least 8 characters.' })
  @MaxLength(72, { message: 'The password must be at most 72 characters.' })
  @Matches(/\d/, { message: 'The password must contain a number.' })
  @Matches(/[A-Z]/, {
    message: 'The password must contain an uppercase letter.',
  })
  password: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  lastName?: string;

  // The token of the invite link the sign-up started from: the new account joins that workspace.
  // An unusable one never blocks the sign-up (AuthService falls back to a personal workspace).
  @IsOptional()
  @IsString()
  invite?: string;
}
