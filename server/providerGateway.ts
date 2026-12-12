/**
 * HUSH multi-provider gateway.
 * Credentials are read only from server environment variables.
 * Provider model IDs are configurable; no provider is reported as configured
 * unless its credential is present.
 */
export const PROVIDER_IDS = [
  'gemini', 'openai', 'anthropic', 'nvidia', 'openrouter', 'grok', 'groq', 'deepseek',
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

type ProviderDefinition = {
  id: ProviderId;
  label: string;
  envKey: string;
  baseUrl: string;
  protocol: 'openai-compatible' | 'anthropic' | 'gemini';
  defaultModel: string;
};

const DEFINITIONS: ProviderDefinition[] = [
  { id: 'gemini', label: 'Google Gemini', envKey: 'GEMINI_API_KEY', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', protocol: 'gemini', defaultModel: 'gemini-2.5-flash' },
  { id: 'openai', label: 'OpenAI', envKey: 'OPENAI_API_KEY', baseUrl: 'https://api.openai.com/v1', protocol: 'openai-compatible', defaultModel: 'gpt-4.1-mini' },
  { id: 'anthropic', label: 'Anthropic', envKey: 'ANTHROPIC_API_KEY', baseUrl: 'https://api.anthropic.com/v1', protocol: 'anthropic', defaultModel: 'claude-sonnet-4-5' },
  { id: 'nvidia', label: 'NVIDIA NIM', envKey: 'NVIDIA_API_KEY', baseUrl: 'https://integrate.api.nvidia.com/v1', protocol: 'openai-compatible', defaultModel: 'meta/llama-3.3-70b-instruct' },
  { id: 'openrouter', label: 'OpenRouter', envKey: 'OPENROUTER_API_KEY', baseUrl: 'https://openrouter.ai/api/v1', protocol: 'openai-compatible', defaultModel: 'openrouter/auto' },
  { id: 'grok', label: 'xAI Grok', envKey: 'XAI_API_KEY', baseUrl: 'https://api.x.ai/v1', protocol: 'openai-compatible', defaultModel: 'grok-3-mini' },
  { id: 'groq', label: 'Groq', envKey: 'GROQ_API_KEY', baseUrl: 'https://api.groq.com/openai/v1', protocol: 'openai-compatible', defaultModel: 'llama-3.3-70b-versatile' },
  { id: 'deepseek', label: 'DeepSeek', envKey: 'DEEPSEEK_API_KEY', baseUrl: 'https://api.deepseek.com/v1', protocol: 'openai-compatible', defaultModel: 'deepseek-chat' },
];

export type ProviderMessage = { role: 'user' | 'assistant'; content: string };

export type ProviderCallOptions = {
  provider: ProviderId;
  model?: string;
  system: string;
  messages: ProviderMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
};

export type ProviderCallResult = {
  provider: ProviderId;
  model: string;
  text: string;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
};

function getDefinition(id: ProviderId) {
  const definition = DEFINITIONS.find((item) => item.id === id);
  if (!definition) throw new Error('Unsupported AI provider.');
  return definition;
}

function getApiKey(definition: ProviderDefinition) {
  const key = process.env[definition.envKey]?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error(`${definition.label} is not configured on the server.`);
  }
  return key;
}

export function getAvailableProviders() {
  return DEFINITIONS.map(({ id, label, envKey, defaultModel }) => ({
    id,
    label,
    configured: Boolean(process.env[envKey]?.trim() && process.env[envKey] !== 'MY_GEMINI_API_KEY'),
    defaultModel,
    modelOverride: process.env[`HUSH_MODEL_${id.toUpperCase()}`] || null,
  }));
}

async function requestJson(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const body = await response.text();
    let data: any;
    try { data = body ? JSON.parse(body) : {}; } catch { data = { error: body.slice(0, 1000) }; }
    if (!response.ok) {
      const detail = typeof data?.error?.message === 'string'
        ? data.error.message
        : typeof data?.message === 'string' ? data.message : `HTTP ${response.status}`;
      throw new Error(`Provider request failed (${response.status}): ${detail.slice(0, 500)}`);
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export async function callProvider(options: ProviderCallOptions): Promise<ProviderCallResult> {
  const definition = getDefinition(options.provider);
  const apiKey = getApiKey(definition);
  const model = options.model?.trim()
    || process.env[`HUSH_MODEL_${definition.id.toUpperCase()}`]?.trim()
    || definition.defaultModel;
  const started = Date.now();
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 60_000, 5_000), 180_000);
  let text = '';
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;

  if (definition.protocol === 'anthropic') {
    const data = await requestJson(`${definition.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        system: options.system,
        messages: options.messages,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.4,
      }),
    }, timeoutMs);
    text = Array.isArray(data.content)
      ? data.content.filter((part: any) => part.type === 'text').map((part: any) => part.text).join('\n')
      : '';
    inputTokens = data.usage?.input_tokens;
    outputTokens = data.usage?.output_tokens;
  } else if (definition.protocol === 'gemini') {
    const contents = options.messages.map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));
    const data = await requestJson(
      `${definition.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.system }] },
          contents,
          generationConfig: {
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxTokens ?? 4096,
          },
        }),
      },
      timeoutMs,
    );
    text = data.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('') || '';
    inputTokens = data.usageMetadata?.promptTokenCount;
    outputTokens = data.usageMetadata?.candidatesTokenCount;
  } else {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    };
    if (definition.id === 'openrouter') {
      if (process.env.APP_URL) headers['HTTP-Referer'] = process.env.APP_URL;
      headers['X-Title'] = 'HUSH Multi-Agent';
    }
    const data = await requestJson(`${definition.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: options.system },
          ...options.messages,
        ],
        temperature: options.temperature ?? 0.4,
        max_tokens: options.maxTokens ?? 4096,
      }),
    }, timeoutMs);
    text = data.choices?.[0]?.message?.content || '';
    inputTokens = data.usage?.prompt_tokens;
    outputTokens = data.usage?.completion_tokens;
  }

  if (!text.trim()) throw new Error(`${definition.label} returned an empty response.`);
  return {
    provider: definition.id,
    model,
    text,
    latencyMs: Date.now() - started,
    inputTokens,
    outputTokens,
  };
}

/** Try configured providers in caller-defined order; only retry provider failures. */
export async function callProviderWithFallback(
  options: Omit<ProviderCallOptions, 'provider'> & { providers: ProviderId[] },
): Promise<ProviderCallResult> {
  const failures: string[] = [];
  for (const provider of options.providers) {
    if (!getAvailableProviders().some((item) => item.id === provider && item.configured)) continue;
    try {
      return await callProvider({ ...options, provider });
    } catch (error) {
      failures.push(`${provider}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }
  throw new Error(failures.length
    ? `No configured HUSH AI provider succeeded. ${failures.join(' | ')}`
    : 'No AI provider is configured. Add at least one provider API key in the server environment.');
}
