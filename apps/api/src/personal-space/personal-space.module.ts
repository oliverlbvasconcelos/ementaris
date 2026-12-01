import { Module } from '@nestjs/common';
import { PersonalSpaceController } from './personal-space.controller';
import { PersonalSpaceService } from './personal-space.service';

@Module({
  controllers: [PersonalSpaceController],
  providers: [PersonalSpaceService],
})
export class PersonalSpaceModule {}
