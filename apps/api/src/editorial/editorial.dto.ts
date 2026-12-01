import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAreaDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  slug!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(400)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string;
}

export class UpdateAreaDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  color?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateEngineDto {
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(600)
  description!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  areaSlug!: string;

  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  sourceSlugs!: string[];

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  promptTemplate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  promptVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  modelName?: string;

  @IsOptional()
  @IsObject()
  mracWeights?: Record<string, number>;

  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;

  @IsOptional()
  @IsIn(['PRIVATE', 'COMMUNITY_PENDING'])
  visibility?: 'PRIVATE' | 'COMMUNITY_PENDING';

  @IsOptional()
  @IsIn(['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'MANUAL'])
  cadence?: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'MANUAL';

  @IsOptional()
  @IsBoolean()
  runInitialTest?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  curriculumContext?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedProgramIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedComponentIds?: string[];

  @IsOptional()
  @IsObject()
  filters?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  extractionPrompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  mracScoringPrompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  synthesisPrompt?: string;

  @IsOptional()
  @IsBoolean()
  termsAccepted?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  termsVersion?: string;
}

export class UpdateEngineDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @IsOptional()
  @IsString()
  areaSlug?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sourceSlugs?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  promptTemplate?: string;

  @IsOptional()
  @IsString()
  promptVersion?: string;

  @IsOptional()
  @IsString()
  modelName?: string;

  @IsOptional()
  @IsObject()
  mracWeights?: Record<string, number>;

  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;

  @IsOptional()
  @IsIn(['PRIVATE', 'COMMUNITY_PENDING'])
  visibility?: 'PRIVATE' | 'COMMUNITY_PENDING';

  @IsOptional()
  @IsIn(['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'MANUAL'])
  cadence?: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'MANUAL';

  @IsOptional()
  @IsBoolean()
  runInitialTest?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  curriculumContext?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedProgramIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedComponentIds?: string[];

  @IsOptional()
  @IsObject()
  filters?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  extractionPrompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  mracScoringPrompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  synthesisPrompt?: string;

  @IsOptional()
  @IsBoolean()
  termsAccepted?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  termsVersion?: string;
}

export class ImportEngineDto {
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(600)
  description!: string;

  @IsString()
  areaSlug!: string;

  @IsArray()
  @IsString({ each: true })
  sourceSlugs!: string[];

  @IsString()
  promptTemplate!: string;

  @IsOptional()
  @IsString()
  promptVersion?: string;

  @IsOptional()
  @IsString()
  modelName?: string;

  @IsOptional()
  @IsObject()
  mracWeights?: Record<string, number>;

  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  importedFromId?: string;
}

export class RunEngineDto {
  @IsString()
  @MinLength(4)
  @MaxLength(200)
  topic!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1200)
  focusContext?: string;

  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsOptional()
  @IsString()
  programId?: string;

  @IsOptional()
  @IsString()
  componentId?: string;
}

export class CurationChecklistDto {
  @IsBoolean()
  sourceExists!: boolean;

  @IsBoolean()
  metadataChecked!: boolean;

  @IsBoolean()
  excerptSupportsClaim!: boolean;

  @IsBoolean()
  curriculumAdherence!: boolean;
}

export class CurationEditsDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(300) title?: string;
  @IsOptional() @IsString() @MaxLength(6000) summary?: string;
  @IsOptional() @IsString() @MaxLength(12000) argumentation?: string;
  @IsOptional() @IsString() @MaxLength(4000) practicalActivity?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(30) verifiedFacts?: Array<Record<string, unknown>>;
  @IsOptional() @IsArray() @ArrayMaxSize(30) interpretations?: Array<Record<string, unknown>>;
  @IsOptional() @IsArray() @ArrayMaxSize(30) uncertainties?: Array<Record<string, unknown>>;
  @IsOptional() @IsString() @MaxLength(3000) curatorNotes?: string;
  @IsOptional() @IsObject() editNotes?: Record<string, string>;
}

export class ReviewStudyUnitDto {
  @IsIn(['APPROVE', 'REJECT', 'SUSPEND'])
  decision!: 'APPROVE' | 'REJECT' | 'SUSPEND';

  /** Edições humanas completas aplicadas ao texto da IA antes de publicar (gera diff auditável). */
  @IsOptional()
  @ValidateNested()
  @Type(() => CurationEditsDto)
  edits?: CurationEditsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CurationChecklistDto)
  checklist?: CurationChecklistDto;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  note?: string;

  @IsOptional()
  @IsBoolean()
  publishToFederation?: boolean;
}

export class CreateUnitCommentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(2500)
  content!: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  suggestedSourceUrl?: string;
}

export class ModerateCommentDto {
  @IsBoolean()
  isHidden!: boolean;
}

export class ShareUnitToClassDto {
  @IsString()
  unitId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}

export class ApplyCollaboratorDto {
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  requestedAreas!: string[];

  @IsString()
  @MinLength(15)
  @MaxLength(2000)
  motivation!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  lattesUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  githubUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  linkedinUrl?: string;
}

export class ReviewCollaboratorAppDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assignedAreas?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNotes?: string;
}

export class UpdateCollaboratorProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  lattesUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  githubUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  linkedinUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  orcidUrl?: string | null;
}

export class ReviewCommunityEngineDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  @MaxLength(800)
  note?: string;
}

export class UpdateGovernanceDto {
  @IsOptional()
  @IsBoolean()
  syncEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  syncHubUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  lgpdAnonymizeUsers?: boolean;

  @IsOptional()
  @IsInt()
  @Min(10000)
  @Max(100000000)
  monthlyTokenLimit?: number;

  @IsOptional()
  @IsObject()
  mracDefaultCriteria?: Record<string, number>;
}

export class UpdateOrgMracDto {
  @IsObject()
  mracCriteria!: Record<string, number>;
}

export class ToggleCloudPlanDto {
  @IsBoolean()
  cloudPlanActive!: boolean;
}

export class TestEngineDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  topic!: string;
}

export class CreateSourceRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  officialUrl!: string;

  @IsIn(['SCIENTIFIC_PORTAL', 'PUBLIC_LEGISLATION', 'OPEN_DATA', 'RSS_OAI'])
  sourceType!: 'SCIENTIFIC_PORTAL' | 'PUBLIC_LEGISLATION' | 'OPEN_DATA' | 'RSS_OAI';

  @IsString()
  @MinLength(10)
  @MaxLength(1500)
  justification!: string;
}

export class TriggerCollectionDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  topic?: string;

  @IsOptional()
  @IsBoolean()
  isInitialTest?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxPautas?: number;

  @IsOptional()
  @IsBoolean()
  sync?: boolean;
}

export class ToggleEngineStatusDto {
  @IsIn(['ACTIVE', 'PAUSED'])
  status!: 'ACTIVE' | 'PAUSED';
}
