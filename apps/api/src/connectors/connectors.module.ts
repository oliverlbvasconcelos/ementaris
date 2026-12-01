import { Global, Module } from '@nestjs/common';
import { SourceConnectorRegistry } from './source-connector.registry';

@Global()
@Module({
  providers: [SourceConnectorRegistry],
  exports: [SourceConnectorRegistry],
})
export class ConnectorsModule {}
