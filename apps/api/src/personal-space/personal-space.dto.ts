import { IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreatePersonalResourceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  content!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
