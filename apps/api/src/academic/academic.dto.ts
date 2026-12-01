import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export enum CurriculumStatusDto {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export class CreateProgramDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  degreeLevel!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class CreateCurriculumVersionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  versionCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsInt()
  @Min(1990)
  @Max(2100)
  effectiveYear!: number;
}

export class UpdateCurriculumStatusDto {
  @IsEnum(CurriculumStatusDto)
  status!: CurriculumStatusDto;
}

export class CreateComponentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(20)
  semester!: number;

  @IsInt()
  @Min(1)
  @Max(2000)
  workloadHours!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  credits?: number;

  @IsString()
  @MinLength(5)
  @MaxLength(10000)
  syllabus!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  objectives?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bibliography?: string;
}

export class AddPrerequisiteDto {
  @IsString()
  @MinLength(1)
  prerequisiteId!: string;
}
