import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AdminCreateEngineDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  description!: string;

  @IsString()
  areaSlug!: string;

  @IsArray()
  @IsString({ each: true })
  sourceSlugs!: string[];

  @IsString()
  @MinLength(10)
  promptTemplate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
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
  @IsString()
  @MaxLength(64)
  cronSchedule?: string;

  @IsOptional()
  @IsBoolean()
  isOfficialHub?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(50_000_000)
  tokenBudgetMonthly?: number;
}

export class AdminUpdateEngineDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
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
  promptTemplate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  promptVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  modelName?: string;

  @IsOptional()
  @IsObject()
  mracWeights?: Record<string, number>;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  cronSchedule?: string | null;

  @IsOptional()
  @IsBoolean()
  isOfficialHub?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(50_000_000)
  tokenBudgetMonthly?: number;
}

export class AdminRunEngineDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  topic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  focusContext?: string;
}

export class AdminReviewCommunityEngineDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AdminReviewCollaboratorAppDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assignedAreas?: string[];

  @IsOptional()
  @IsBoolean()
  grantCloudPlan?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50_000_000)
  cloudMonthlyQuota?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reviewNotes?: string;
}

export class AdminModerateUnitDto {
  @IsIn(['SUSPEND', 'REOPEN'])
  action!: 'SUSPEND' | 'REOPEN';

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdminRevokeCertificateDto {
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  certificateHash!: string;

  @IsString()
  userId!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdminVerifyCertificateDto {
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  certificateHash!: string;
}

export class AdminReviewUniversityClaimDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reviewNotes?: string;
}

export class AdminUpdateSourceDto {
  @IsIn(['ACTIVE', 'DEGRADED', 'INACTIVE'])
  operationalStatus!: 'ACTIVE' | 'DEGRADED' | 'INACTIVE';
}

export class AdminUpdateBlockedDomainsDto {
  @IsArray()
  @IsString({ each: true })
  blockedDomains!: string[];
}

export class AdminReviewSourceRequestDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(800)
  reviewNotes?: string;
}

export class AdminUpdateUserRoleDto {
  @IsOptional()
  @IsBoolean()
  isHubAdmin?: boolean;

  @IsOptional()
  @IsIn(['SELF_LEARNER', 'STUDENT', 'FACULTY', 'ADMIN', 'COLLABORATOR', 'HUB_ADMIN'])
  perspective?: 'SELF_LEARNER' | 'STUDENT' | 'FACULTY' | 'ADMIN' | 'COLLABORATOR' | 'HUB_ADMIN';

  @IsOptional()
  @IsIn(['NONE', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'])
  collaboratorStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  collaboratorAreas?: string[];

  @IsOptional()
  @IsBoolean()
  cloudPlanActive?: boolean;
}

export class AdminUpdateUserStatusDto {
  @IsBoolean()
  isActive!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AdminCreateFederatedInstanceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  organizationName!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(300)
  baseUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  platformVersion?: string;

  @IsOptional()
  @IsIn(['READ_ONLY', 'PUBLIC_METADATA'])
  syncMode?: 'READ_ONLY' | 'PUBLIC_METADATA';
}

export class AdminRevokeFederatedInstanceDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdminUpdateCloudPlansDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  freeMonthlyExecutions?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  cloudMonthlyExecutions?: number;

  @IsOptional()
  @IsInt()
  @Min(10_000)
  @Max(500_000_000)
  monthlyTokenLimit?: number;

  @IsOptional()
  @IsBoolean()
  syncEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  syncHubUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  lgpdAnonymizeUsers?: boolean;
}

export class AdminAssignSponsoredQuotaDto {
  @IsEmail()
  email!: string;

  @IsBoolean()
  cloudPlanActive!: boolean;

  @IsInt()
  @Min(10_000)
  @Max(100_000_000)
  cloudMonthlyQuota!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(240)
  reason!: string;
}

export class AdminUpdateAiLimitsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000)
  dailyCostLimitUsd?: number;

  @IsOptional()
  @IsInt()
  @Min(10_000)
  @Max(500_000_000)
  monthlyTokenLimit?: number;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  defaultSynthesisModel?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  defaultMracModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  aiApiKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  aiApiUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  aiModel?: string;
}
