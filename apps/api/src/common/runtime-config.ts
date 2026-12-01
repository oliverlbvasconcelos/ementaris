import path from 'node:path';

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function isTestRuntime(): boolean {
  return process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
}

export function shouldExposeDevTokens(): boolean {
  if (isTestRuntime()) return true;
  return process.env.NODE_ENV === 'development' && process.env.ALLOW_DEV_TOKENS === 'true';
}

export function isSwaggerEnabled(): boolean {
  if (process.env.ENABLE_SWAGGER === 'true') return true;
  if (process.env.ENABLE_SWAGGER === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function isDemoModeEnabled(): boolean {
  return process.env.ENABLE_DEMO_MODE !== 'false';
}

export function isTrustProxyEnabled(): boolean {
  return process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1';
}

export function getSessionTtlMs(): number {
  const hours = parseBoundedInt(process.env.SESSION_TTL_HOURS, 168, 1, 720);
  return hours * 60 * 60 * 1000;
}

export function getVerificationTokenTtlMs(): number {
  const hours = parseBoundedInt(process.env.VERIFICATION_TOKEN_TTL_HOURS, 24, 1, 168);
  return hours * 60 * 60 * 1000;
}

export function getResetTokenTtlMs(): number {
  const minutes = parseBoundedInt(process.env.RESET_TOKEN_TTL_MINUTES, 30, 5, 240);
  return minutes * 60 * 1000;
}

export function getInvitationTtlMs(): number {
  const days = parseBoundedInt(process.env.INVITATION_TTL_DAYS, 7, 1, 90);
  return days * 24 * 60 * 60 * 1000;
}

export function getDemoTtlMs(): number {
  const hours = parseBoundedInt(process.env.DEMO_TTL_HOURS, 24, 1, 168);
  return hours * 60 * 60 * 1000;
}

export function getMaxDocumentBytes(): number {
  return parseBoundedInt(
    process.env.MAX_DOCUMENT_BYTES,
    10 * 1024 * 1024,
    256 * 1024,
    50 * 1024 * 1024,
  );
}

export function getStorageBaseDir(): string {
  const configured = process.env.LOCAL_STORAGE_DIR || process.env.STORAGE_DIR;
  if (configured && configured.trim().length > 0) {
    return path.resolve(configured.trim());
  }
  return path.resolve(process.cwd(), 'storage');
}

export function getSourcesDefaultRateLimitPerMin(): number {
  return parseBoundedInt(process.env.SOURCES_RATE_LIMIT_PER_MIN, 30, 1, 300);
}

export function getAiConfig(): {
  apiKey: string | null;
  apiUrl: string;
  model: string;
  timeoutMs: number;
} {
  const explicitKey = (process.env.AI_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  const usingGeminiFallback = !explicitKey && !openaiKey && Boolean(geminiKey);
  const apiKey = explicitKey || openaiKey || geminiKey || null;
  const apiUrl =
    (process.env.AI_API_URL || '').trim() ||
    (usingGeminiFallback
      ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
      : 'https://api.openai.com/v1/chat/completions');
  const model =
    (process.env.AI_MODEL || process.env.OPENAI_MODEL || '').trim() ||
    (usingGeminiFallback ? 'gemini-2.0-flash' : 'gpt-4o-mini');
  const timeoutMs = parseBoundedInt(process.env.AI_TIMEOUT_MS, 15000, 2000, 60000);
  return { apiKey, apiUrl, model, timeoutMs };
}

export function getTranslationTimeoutMs(): number {
  return parseBoundedInt(process.env.TRANSLATION_TIMEOUT_MS, 12000, 2000, 60000);
}

export function getConnectorTimeoutMs(): number {
  return parseBoundedInt(process.env.CONNECTOR_TIMEOUT_MS, 12000, 2000, 60000);
}

export function getConnectorUserAgent(): string {
  const publicUrl =
    (process.env.APP_PUBLIC_URL || process.env.APP_WEB_URL || '').trim() ||
    'https://ementaris.vercel.app';
  return (
    (process.env.CONNECTOR_USER_AGENT || '').trim() ||
    `Ementaris/0.1 (Academic Curriculum Platform; +${publicUrl})`
  );
}

export function isHubInstanceMode(): boolean {
  const instanceMode = (process.env.INSTANCE_MODE || '').trim().toLowerCase();
  if (instanceMode === 'hub' || instanceMode === 'cloud') return true;
  if (instanceMode === 'self-hosted') return false;
  return (process.env.DEPLOYMENT_MODE || 'self-hosted').trim().toLowerCase() === 'cloud';
}

export function getFederationConfig(): {
  hubCentralUrl: string;
  readEnabled: boolean;
  publishPublicUnits: boolean;
} {
  return {
    hubCentralUrl:
      (process.env.HUB_CENTRAL_API_URL || process.env.HUB_CENTRAL_URL || '')
        .trim()
        .replace(/\/+$/, '') || 'https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io',
    readEnabled: (process.env.HUB_FEDERATION_READ_ENABLED || 'true').toLowerCase() !== 'false',
    publishPublicUnits:
      (process.env.HUB_FEDERATION_PUBLISH_PUBLIC_UNITS || 'true').toLowerCase() !== 'false',
  };
}

export function getRateLimitConfig(): {
  enabled: boolean;
  windowMs: number;
  generalMax: number;
  authMax: number;
  demoMax: number;
} {
  const enabled =
    process.env.RATE_LIMIT_ENABLED === 'true'
      ? true
      : process.env.RATE_LIMIT_ENABLED === 'false'
        ? false
        : !isTestRuntime();
  return {
    enabled,
    windowMs: parseBoundedInt(process.env.THROTTLE_TTL_MS, 60_000, 5_000, 3_600_000),
    generalMax: parseBoundedInt(process.env.THROTTLE_LIMIT, 240, 10, 5000),
    authMax: parseBoundedInt(process.env.AUTH_THROTTLE_LIMIT, 30, 3, 500),
    demoMax: parseBoundedInt(process.env.DEMO_THROTTLE_LIMIT, 15, 2, 200),
  };
}
