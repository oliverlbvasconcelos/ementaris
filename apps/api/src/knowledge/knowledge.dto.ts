import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class LinkSourceDto {
  @IsString()
  @MinLength(1)
  sourceRecordId!: string;

  @IsEnum(['PRIMARY_BIBLIOGRAPHY', 'COMPLEMENTARY', 'REGULATORY', 'RESEARCH'])
  linkType!: 'PRIMARY_BIBLIOGRAPHY' | 'COMPLEMENTARY' | 'REGULATORY' | 'RESEARCH';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  relevanceScore?: number;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  rationale?: string;
}

export class GenerateProposalDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  focusNotes?: string;
}

export class UpdateProposalDto {
  @IsOptional()
  @IsString()
  @MinLength(5)
  editedSyllabus?: string;

  @IsOptional()
  @IsString()
  editedBibliography?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNotes?: string;
}

export class ReviewProposalDto {
  @IsEnum(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsBoolean()
  applyToComponent?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNotes?: string;
}
