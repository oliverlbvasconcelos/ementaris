import { Module } from '@nestjs/common';
import { EditorialController } from './editorial.controller';
import { EditorialService } from './editorial.service';
import { EditorialWorkerService } from './editorial-worker.service';
import { EditorialLlmClientService } from './llm-client.service';
import { PautaPipelineService } from './pauta-pipeline.service';

@Module({
  controllers: [EditorialController],
  providers: [
    EditorialLlmClientService,
    PautaPipelineService,
    EditorialWorkerService,
    EditorialService,
  ],
  exports: [
    EditorialLlmClientService,
    PautaPipelineService,
    EditorialWorkerService,
    EditorialService,
  ],
})
export class EditorialModule {}
