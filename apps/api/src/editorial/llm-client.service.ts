import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { getAiConfig } from '../common/runtime-config';
import { decryptSecret } from '../modules/mail/mail-crypto.util';
import { PrismaService } from '../prisma/prisma.service';

export interface LlmJsonCallParams {
  systemPrompt: string;
  userPrompt: string;
  modelOverride?: string | null;
  temperature?: number;
  fetchImpl?: typeof fetch;
}

export interface LlmJsonCallResult<T> {
  ok: boolean;
  providerMode: 'llm' | 'deterministic_fallback';
  modelUsed: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  data: T | null;
  error: string | null;
}

/**
 * Estimate USD cost per 1M tokens for common models (OpenAI, Gemini, Claude, OpenRouter).
 */
function estimateCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const m = model.toLowerCase();
  let inputPer1M = 0.15;
  let outputPer1M = 0.6;

  if (m.includes('gpt-4o') && !m.includes('mini')) {
    inputPer1M = 2.5;
    outputPer1M = 10.0;
  } else if (m.includes('gemini-2.5-pro') || m.includes('gemini-1.5-pro')) {
    inputPer1M = 1.25;
    outputPer1M = 5.0;
  } else if (m.includes('gemini') && m.includes('flash')) {
    inputPer1M = 0.1;
    outputPer1M = 0.4;
  } else if (m.includes('claude-3-5-sonnet') || m.includes('claude-sonnet')) {
    inputPer1M = 3.0;
    outputPer1M = 15.0;
  }

  const usd = (promptTokens / 1_000_000) * inputPer1M + (completionTokens / 1_000_000) * outputPer1M;
  return Number(usd.toFixed(6));
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

@Injectable()
export class EditorialLlmClientService {
  private readonly logger = new Logger(EditorialLlmClientService.name);

  constructor(@Optional() @Inject(PrismaService) private readonly prisma?: PrismaService) {}

  private async resolveEffectiveConfig(): Promise<{
    apiKey: string | null;
    apiUrl: string;
    model: string;
    timeoutMs: number;
  }> {
    const envConfig = getAiConfig();
    if (this.prisma) {
      try {
        const settings = await this.prisma.governanceSettings.findUnique({
          where: { id: 'singleton' },
          select: { encryptedAiApiKey: true, aiApiUrl: true, aiModel: true },
        });
        if (settings?.encryptedAiApiKey) {
          const decrypted = decryptSecret(settings.encryptedAiApiKey);
          if (decrypted.trim().length > 0) {
            return {
              apiKey: decrypted.trim(),
              apiUrl: settings.aiApiUrl?.trim() || envConfig.apiUrl,
              model: settings.aiModel?.trim() || envConfig.model,
              timeoutMs: envConfig.timeoutMs,
            };
          }
        }
      } catch (err) {
        this.logger.warn(
          `Não foi possível descriptografar chave de IA institucional (fallback para env): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return envConfig;
  }

  isConfigured(): boolean {
    return Boolean(getAiConfig().apiKey);
  }

  async callJson<T>(params: LlmJsonCallParams): Promise<LlmJsonCallResult<T>> {
    const started = Date.now();
    const config = await this.resolveEffectiveConfig();
    if (!config.apiKey) {
      return {
        ok: false,
        providerMode: 'deterministic_fallback',
        modelUsed: 'deterministic-local',
        latencyMs: Date.now() - started,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        data: null,
        error: 'Chave de IA não configurada (executando em modo determinístico local).',
      };
    }

    const model =
      params.modelOverride &&
      params.modelOverride.trim().length > 0 &&
      params.modelOverride !== 'editorial-engine-v2'
        ? params.modelOverride.trim()
        : config.model;

    const fetchImpl = params.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(15_000, config.timeoutMs));

    try {
      const res = await fetchImpl(config.apiUrl, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: params.temperature ?? 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
        }),
      });
      clearTimeout(timer);

      const latencyMs = Date.now() - started;
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const msg = `LLM HTTP ${res.status}: ${errBody.slice(0, 200)}`;
        this.logger.warn(msg);
        return {
          ok: false,
          providerMode: 'deterministic_fallback',
          modelUsed: 'deterministic-local',
          latencyMs,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          costUsd: 0,
          data: null,
          error: msg,
        };
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const content = json.choices?.[0]?.message?.content;
      if (!content) {
        return {
          ok: false,
          providerMode: 'deterministic_fallback',
          modelUsed: 'deterministic-local',
          latencyMs,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          costUsd: 0,
          data: null,
          error: 'LLM retornou resposta vazia.',
        };
      }

      const parsed = JSON.parse(extractJsonObject(content)) as T;
      const promptTokens = json.usage?.prompt_tokens ?? Math.round((params.systemPrompt.length + params.userPrompt.length) / 4);
      const completionTokens = json.usage?.completion_tokens ?? Math.round(content.length / 4);
      const totalTokens = json.usage?.total_tokens ?? promptTokens + completionTokens;
      const costUsd = estimateCostUsd(model, promptTokens, completionTokens);

      return {
        ok: true,
        providerMode: 'llm',
        modelUsed: model,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens,
        costUsd,
        data: parsed,
        error: null,
      };
    } catch (err) {
      clearTimeout(timer);
      const msg = err instanceof Error ? err.message : 'Erro desconhecido ao chamar LLM';
      this.logger.warn(`LLM call failed (${model}): ${msg}`);
      return {
        ok: false,
        providerMode: 'deterministic_fallback',
        modelUsed: 'deterministic-local',
        latencyMs: Date.now() - started,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        data: null,
        error: msg,
      };
    }
  }
}
