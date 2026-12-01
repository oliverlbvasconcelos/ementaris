import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ExtractedComponentCandidateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsInt()
  @Min(1)
  semester!: number;

  @IsInt()
  @Min(1)
  workloadHours!: number;

  @IsInt()
  @Min(0)
  credits!: number;

  @IsString()
  @MinLength(1)
  syllabus!: string;

  @IsOptional()
  @IsString()
  objectives!: string | null;

  @IsOptional()
  @IsString()
  bibliography!: string | null;

  @IsArray()
  @IsString({ each: true })
  prerequisitesCodes!: string[];

  @IsNumber()
  confidence!: number;

  @IsString()
  evidence!: string;

  @IsArray()
  @IsString({ each: true })
  uncertainties!: string[];
}

export class UpdateExtractionItemsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExtractedComponentCandidateDto)
  items!: ExtractedComponentCandidateDto[];

  @IsOptional()
  @IsString()
  baseCurriculumId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ApproveDocumentDto {
  @IsString()
  @MinLength(1)
  programId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  versionCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsInt()
  @Min(1950)
  effectiveYear!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class RejectDocumentDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
