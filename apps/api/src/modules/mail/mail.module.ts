import { Global, Module } from '@nestjs/common';
import { InstanceAdminGuard } from './instance-admin.guard';
import { MailAdminController } from './mail-admin.controller';
import { MailQueueService } from './mail-queue.service';
import { MailSettingsService } from './mail-settings.service';
import { MailService } from './mail.service';
import { UrlResolverService } from './url-resolver.service';

@Global()
@Module({
  controllers: [MailAdminController],
  providers: [
    UrlResolverService,
    MailSettingsService,
    MailQueueService,
    MailService,
    InstanceAdminGuard,
  ],
  exports: [
    UrlResolverService,
    MailSettingsService,
    MailQueueService,
    MailService,
  ],
})
export class MailModule {}
