import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PerspectiveDto } from '../auth/auth.dto';

export enum OrganizationTypeDto {
  UNIVERSITY = 'UNIVERSITY',
  RESEARCH_GROUP = 'RESEARCH_GROUP',
  INDEPENDENT = 'INDEPENDENT',
}

export class UpdateMyProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  username?: string;

  @IsOptional()
  @IsEnum(PerspectiveDto)
  perspective?: PerspectiveDto;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  headline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  bio?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  institutionText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  courseOrArea?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  interests?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  websiteUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  lattesUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  githubUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  linkedinUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  showBio?: boolean;

  @IsOptional()
  @IsBoolean()
  showInstitution?: boolean;

  @IsOptional()
  @IsBoolean()
  showInterests?: boolean;

  @IsOptional()
  @IsBoolean()
  showSocialLinks?: boolean;

  @IsOptional()
  @IsBoolean()
  showMemberships?: boolean;

  @IsOptional()
  @IsBoolean()
  showContributions?: boolean;
}

export class UpdateMyMembershipDto {
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string | null;
}

export class UpdateInstitutionProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(48)
  slug?: string;

  @IsOptional()
  @IsEnum(OrganizationTypeDto)
  type?: OrganizationTypeDto;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  websiteUrl?: string | null;

  @IsOptional()
  @IsObject()
  socialLinks?: {
    lattes?: string | null;
    github?: string | null;
    linkedin?: string | null;
    instagram?: string | null;
    youtube?: string | null;
  };

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  knowledgeAreas?: string[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  showMembers?: boolean;
}
