import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export const TRANSLATABLE_ENTITY_TYPES = [
  'CURRICULUM_COMPONENT',
  'COMMUNITY_RESOURCE',
  'LEARNING_PATH',
  'COURSE_CLASS',
  'TEACHING_MATERIAL',
  'PROPOSAL',
  'CUSTOM',
] as const;

export type TranslatableEntityType = (typeof TRANSLATABLE_ENTITY_TYPES)[number];

export class TranslateContentDto {
  @IsIn(TRANSLATABLE_ENTITY_TYPES)
  entityType!: TranslatableEntityType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  entityId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  fieldName!: string;

  @IsIn(['pt', 'en'])
  sourceLocale!: 'pt' | 'en';

  @IsIn(['pt', 'en'])
  targetLocale!: 'pt' | 'en';

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  text?: string;
}
