import { Module } from '@nestjs/common';
import { AcademicModule } from './academic/academic.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { ClassesModule } from './classes/classes.module';
import { CommunityModule } from './community/community.module';
import { ConnectorsModule } from './connectors/connectors.module';
import { DemoModule } from './demo/demo.module';
import { DocumentsModule } from './documents/documents.module';
import { EditorialModule } from './editorial/editorial.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { LearningModule } from './learning/learning.module';
import { MailModule } from './modules/mail/mail.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { PersonalSpaceModule } from './personal-space/personal-space.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfilesModule } from './profiles/profiles.module';
import { SourcesModule } from './sources/sources.module';
import { SystemModule } from './system/system.module';
import { TranslationsModule } from './translations/translations.module';

@Module({
  imports: [
    PrismaModule,
    ConnectorsModule,
    MailModule,
    SystemModule,
    AuthModule,
    CatalogModule,
    PersonalSpaceModule,
    OrganizationsModule,
    AcademicModule,
    DocumentsModule,
    SourcesModule,
    KnowledgeModule,
    LearningModule,
    ClassesModule,
    CommunityModule,
    TranslationsModule,
    DemoModule,
    EditorialModule,
    AdminModule,
    ProfilesModule,
  ],
})
export class AppModule {}
