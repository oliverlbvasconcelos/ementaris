import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateClassDto {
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
  @MaxLength(32)
  term!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  componentId?: string;
}

export class AddClassMemberDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsEnum(['TEACHER', 'STUDENT'])
  role!: 'TEACHER' | 'STUDENT';
}

export class JoinClassByInviteDto {
  @IsString()
  @MinLength(4)
  @MaxLength(32)
  inviteCode!: string;
}

export class InviteClassStudentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  emails!: string[];
}

export class CreateMaterialDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsEnum(['READING', 'SLIDES', 'VIDEO', 'LINK', 'REPOSITORY', 'GUIDE'])
  materialType!: 'READING' | 'SLIDES' | 'VIDEO' | 'LINK' | 'REPOSITORY' | 'GUIDE';

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  content?: string;

  @IsOptional()
  @IsEnum(['CLASS_ONLY', 'ORG_MEMBERS'])
  visibility?: 'CLASS_ONLY' | 'ORG_MEMBERS';

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsString()
  componentId?: string;
}

export class CreateActivityDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(20000)
  instructions!: string;

  @IsEnum(['EXERCISE', 'SEMINAR', 'PROJECT_GUIDE', 'READING_GUIDE', 'DISCUSSION'])
  activityType!: 'EXERCISE' | 'SEMINAR' | 'PROJECT_GUIDE' | 'READING_GUIDE' | 'DISCUSSION';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  estimatedMinutes?: number;

  @IsOptional()
  @IsISO8601()
  dueDate?: string;

  @IsOptional()
  @IsEnum(['CLASS_ONLY', 'ORG_MEMBERS'])
  visibility?: 'CLASS_ONLY' | 'ORG_MEMBERS';

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsString()
  componentId?: string;
}
