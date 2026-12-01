import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export enum OrganizationTypeDto {
  UNIVERSITY = 'UNIVERSITY',
  RESEARCH_GROUP = 'RESEARCH_GROUP',
  INDEPENDENT = 'INDEPENDENT',
}

export enum OrganizationRoleDto {
  ADMIN = 'ADMIN',
  FACULTY = 'FACULTY',
  STUDENT = 'STUDENT',
  CURATOR = 'CURATOR',
}

export enum RequestableRoleDto {
  FACULTY = 'FACULTY',
  STUDENT = 'STUDENT',
  CURATOR = 'CURATOR',
}

export enum RequestDecisionDto {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export class CreateOrganizationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug must contain only lowercase letters, numbers, and hyphens',
  })
  slug!: string;

  @IsEnum(OrganizationTypeDto)
  type!: OrganizationTypeDto;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class RequestMembershipDto {
  @IsEnum(RequestableRoleDto)
  requestedRole!: RequestableRoleDto;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  justification?: string;
}

export class DecideMembershipRequestDto {
  @IsEnum(RequestDecisionDto)
  decision!: RequestDecisionDto;
}

export class CreateInvitationDto {
  @IsEmail()
  email!: string;

  @IsEnum(OrganizationRoleDto)
  role!: OrganizationRoleDto;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(16)
  token!: string;
}

export class UpdateMemberRoleDto {
  @IsEnum(OrganizationRoleDto)
  role!: OrganizationRoleDto;
}

export class CreateUniversityClaimDto {
  @IsEmail()
  institutionalEmail!: string;

  @IsOptional()
  @IsEnum(OrganizationRoleDto)
  requestedRole?: OrganizationRoleDto;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  documentationNote?: string;
}
