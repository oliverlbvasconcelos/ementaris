import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MediaStorageService } from './media-storage.service';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ProfilesController],
  providers: [MediaStorageService, ProfilesService],
  exports: [MediaStorageService, ProfilesService],
})
export class ProfilesModule {}
