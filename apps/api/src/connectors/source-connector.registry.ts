import { Injectable } from '@nestjs/common';
import type { SourceUrlTestResult } from '@ementaris/types';
import type {
  ConnectorExecutionResult,
  ConnectorQueryParams,
  SourceConnector,
} from './connector.types';
import {
  ArxivConnector,
  CrossrefConnector,
  DoajConnector,
  OpenAlexConnector,
  PubMedConnector,
  SciELOConnector,
} from './scientific.connectors';
import {
  BdtdOasisbrConnector,
  DadosGovBrConnector,
  GenericRssOaiConnector,
  LexMLConnector,
} from './public-brazil-and-generic.connectors';

@Injectable()
export class SourceConnectorRegistry {
  private readonly connectors = new Map<string, SourceConnector>();
  private readonly genericConnector = new GenericRssOaiConnector();

  constructor() {
    const builtIns: SourceConnector[] = [
      new OpenAlexConnector(),
      new CrossrefConnector(),
      new SciELOConnector(),
      new ArxivConnector(),
      new PubMedConnector(),
      new DoajConnector(),
      new BdtdOasisbrConnector(),
      new LexMLConnector(),
      new DadosGovBrConnector(),
      this.genericConnector,
    ];

    for (const connector of builtIns) {
      this.register(connector);
    }
  }

  register(connector: SourceConnector): void {
    this.connectors.set(connector.slug, connector);
    for (const alias of connector.aliases ?? []) {
      this.connectors.set(alias, connector);
    }
  }

  get(slug: string): SourceConnector | undefined {
    return this.connectors.get(slug.toLowerCase());
  }

  listRegisteredSlugs(): string[] {
    return [...this.connectors.keys()];
  }

  async execute(slug: string, params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const connector = this.get(slug) ?? (params.customUrl ? this.genericConnector : undefined);
    if (!connector) {
      return {
        sourceSlug: slug,
        sourceName: slug,
        httpStatus: null,
        latencyMs: 0,
        items: [],
        error: `Conector não registrado para o slug "${slug}".`,
      };
    }
    try {
      return await connector.fetchItems({ ...params, requestedSlug: slug.toLowerCase() });
    } catch (err) {
      return {
        sourceSlug: slug,
        sourceName: connector.name,
        httpStatus: null,
        latencyMs: 0,
        items: [],
        error: err instanceof Error ? err.message : 'Erro desconhecido no conector',
      };
    }
  }

  async testSourceUrl(url: string, fetchImpl?: typeof fetch): Promise<SourceUrlTestResult> {
    return this.genericConnector.testUrl(url, fetchImpl);
  }
}
