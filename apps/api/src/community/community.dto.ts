import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateCommunityResourceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(600)
  summary!: string;

  @IsString()
  @MinLength(10)
  content!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  subjectArea!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  license?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  organizationId?: string;
}

export class PublishResourceDto {
  @IsOptional()
  @IsString()
  @MaxLength(400)
  changelog?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  acknowledgePrivacyWarnings?: boolean;
}

export class UnpublishResourceDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class RateResourceDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  comment?: string;
}

export class SearchCommunityDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subjectArea?: string;
}
