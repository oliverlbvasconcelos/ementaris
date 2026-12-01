import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { MailDriver } from '@ementaris/types';

export class UpdateInstanceMailSettingsDto {
  @ApiProperty({ enum: ['resend', 'smtp', 'console', 'disabled'] })
  @IsIn(['resend', 'smtp', 'console', 'disabled'])
  driver!: MailDriver;

  @ApiPropertyOptional({ example: 'https://ementaris.universidade.edu.br' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  appWebUrl?: string | null;

  @ApiProperty({ example: 'Plataforma Ementaris' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fromName!: string;

  @ApiProperty({ example: 'noreply@ementaris.head2b.com' })
  @IsEmail()
  @MaxLength(255)
  fromEmail!: string;

  @ApiPropertyOptional({ example: 'contato@head2b.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  replyTo?: string | null;

  @ApiPropertyOptional({ example: 'smtp.universidade.edu.br' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  smtpHost?: string | null;

  @ApiPropertyOptional({ example: 587 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  smtpPort?: number | null;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  smtpSecure?: boolean;

  @ApiPropertyOptional({ example: 'noreply@universidade.edu.br' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  smtpUser?: string | null;

  @ApiPropertyOptional({
    description: 'Resend API Key (when driver=resend) or SMTP password (when driver=smtp). Omit or leave empty to keep the currently saved secret.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  secret?: string | null;
}
