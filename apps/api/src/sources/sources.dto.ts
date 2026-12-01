import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateSourceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  slug!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsEnum(['BRAZILIAN_PUBLIC', 'INTERNATIONAL_ACADEMIC', 'CODE_REPOSITORY', 'RSS_FEED', 'CUSTOM'])
  category!:
    | 'BRAZILIAN_PUBLIC'
    | 'INTERNATIONAL_ACADEMIC'
    | 'CODE_REPOSITORY'
    | 'RSS_FEED'
    | 'CUSTOM';

  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  description!: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  documentationUrl?: string;

  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  officialUrl!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  license!: string;

  @IsEnum(['NONE', 'API_KEY', 'USER_AGENT'])
  authType!: 'NONE' | 'API_KEY' | 'USER_AGENT';

  @IsInt()
  @Min(1)
  @Max(300)
  rateLimitPerMinute!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  updateFrequency!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(300)
  attributionPolicy!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  limitations?: string;
}

export class SearchSourceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  query!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(25)
  limit?: number;

  @IsOptional()
  @IsString()
  organizationId?: string;
}

export class SourceCandidateInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  externalId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title!: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  authors!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  publishedAt?: string | null;

  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  doi?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  abstract?: string | null;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  keywords!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  license?: string | null;

  @IsString()
  @MinLength(2)
  @MaxLength(400)
  attribution!: string;
}

export class ImportSourceRecordDto {
  @IsString()
  @MinLength(1)
  sourceId!: string;

  @ValidateNested()
  @Type(() => SourceCandidateInputDto)
  candidate!: SourceCandidateInputDto;
}
