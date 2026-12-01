import { IsArray, IsEnum, IsIn, IsOptional, IsString } from 'class-validator';
import { PerspectiveDto } from '../auth/auth.dto';

export class CreateDemoSessionDto {
  @IsOptional()
  @IsEnum(PerspectiveDto)
  perspective?: PerspectiveDto;

  @IsOptional()
  @IsIn(['pt', 'en'])
  locale?: 'pt' | 'en';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  interests?: string[];
}

export class SwitchDemoPerspectiveDto {
  @IsEnum(PerspectiveDto)
  perspective!: PerspectiveDto;
}
