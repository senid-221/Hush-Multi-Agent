/**
 * HUSH multi-provider gateway.
 * Provider credentials are read only from server environment variables.
 * Tool calls are normalized across OpenAI-compatible, Anthropic and Gemini APIs.
 */
export const PROVIDER_IDS = [
  'gemini', 'openai', 'anthropic', 'nvidia', 'openrouter', 'grok', 'groq', 'deepseek', 'alibaba',
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

type ProviderDefinition = {
  id: ProviderId;
  label: string;
  envKey: string;
  baseUrl: string;
  protocol: 'openai-compatible' | 'anthropic' | 'gemini';
  defaultModel: string;
  models: string[];
};

const DEFINITIONS: ProviderDefinition[] = [
  { id: 'gemini', label: 'Google Gemini', envKey: 'GEMINI_API_KEY', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', protocol: 'gemini', defaultModel: 'gemini-2.5-flash', models: ["gemini-2.5-flash","gemini-2.5-pro","gemini-2.0-flash"] },
  { id: 'openai', label: 'OpenAI', envKey: 'OPENAI_API_KEY', baseUrl: 'https://api.openai.com/v1', protocol: 'openai-compatible', defaultModel: 'gpt-4.1-mini', models: ["gpt-4.1","gpt-4.1-mini","gpt-4.1-nano","o4-mini"] },
  { id: 'anthropic', label: 'Anthropic', envKey: 'ANTHROPIC_API_KEY', baseUrl: 'https://api.anthropic.com/v1', protocol: 'anthropic', defaultModel: 'claude-sonnet-4-5', models: ["claude-sonnet-4-5","claude-opus-4-5","claude-haiku-4-5"] },
  { id: 'nvidia', label: 'NVIDIA NIM', envKey: 'NVIDIA_API_KEY', baseUrl: 'https://integrate.api.nvidia.com/v1', protocol: 'openai-compatible', defaultModel: 'meta/llama-3.3-70b-instruct', models: ["meta/llama-3.3-70b-instruct","meta/llama-3.1-405b-instruct","nvidia/llama-3.1-nemotron-70b-instruct"] },
  { id: 'openrouter', label: 'OpenRouter', envKey: 'OPENROUTER_API_KEY', baseUrl: 'https://openrouter.ai/api/v1', protocol: 'openai-compatible', defaultModel: 'openrouter/auto', models: ["openrouter/auto","meta-llama/llama-3.3-70b-instruct","deepseek/deepseek-chat","google/gemini-2.5-flash"] },
  { id: 'grok', label: 'xAI Grok', envKey: 'XAI_API_KEY', baseUrl: 'https://api.x.ai/v1', protocol: 'openai-compatible', defaultModel: 'grok-3-mini', models: ["grok-3","grok-3-mini","grok-2-1212"] },
  { id: 'groq', label: 'Groq', envKey: 'GROQ_API_KEY', baseUrl: 'https://api.groq.com/openai/v1', protocol: 'openai-compatible', defaultModel: 'llama-3.3-70b-versatile', models: ["llama-3.3-70b-versatile","llama-3.1-8b-instant","openai/gpt-oss-120b"] },
  { id: 'deepseek', label: 'DeepSeek', envKey: 'DEEPSEEK_API_KEY', baseUrl: 'https://api.deepseek.com/v1', protocol: 'openai-compatible', defaultModel: 'deepseek-chat', models: ["deepseek-chat","deepseek-reasoner"] },
  { id: 'alibaba', label: 'Alibaba Cloud Model Studio (Qwen)', envKey: 'DASHSCOPE_API_KEY', baseUrl: process.env.DASHSCOPE_BASE_URL?.trim() || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', protocol: 'openai-compatible', defaultModel: 'qwen-plus', models: ["qwen-plus","qwen-max","qwen-turbo","qwen-long","qwen3-235b-a22b","qwen3-coder-plus"] },
];

export type ProviderTool = {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type ProviderToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type ProviderMessage = {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  toolCallId?: string;
  toolCalls?: ProviderToolCall[];
};

export type ProviderCallOptions = {
  provider: ProviderId;
  model?: string;
  system: string;
  messages: ProviderMessage[];
  tools?: ProviderTool[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
};

export type ProviderCallResult = {
  provider: ProviderId;
  model: string;
  text: string;
  toolCalls?: ProviderToolCall[];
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
  const key = (process.env[definition.envKey] || (definition.id === 'alibaba' ? process.env.ALIBABA_CLOUD_API_KEY : undefined))?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error(`${definition.label} is not configured on the server.`);
  }
  return key;
}

export function getAvailableProviders() {
  return DEFINITIONS.map(({ id, label, envKey, defaultModel, models }) => ({
    id,
    label,
    configured: Boolean((process.env[envKey] || (id === 'alibaba' ? process.env.ALIBABA_CLOUD_API_KEY : undefined))?.trim() && (process.env[envKey] || process.env.ALIBABA_CLOUD_API_KEY) !== 'MY_GEMINI_API_KEY'),
    defaultModel: process.env[`HUSH_MODEL_${id.toUpperCase()}`]?.trim() || defaultModel,
    models: Array.from(new Set([...(process.env[`HUSH_MODEL_${id.toUpperCase()}`]?.trim() ? [process.env[`HUSH_MODEL_${id.toUpperCase()}`].trim()] : []), ...models])),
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

function parseToolArguments(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : {};
    } catch { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function geminiSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const rawType = String(schema.type || '').toUpperCase();
  const output: Record<string, unknown> = {};
  if (['OBJECT', 'STRING', 'NUMBER', 'INTEGER', 'BOOLEAN', 'ARRAY'].includes(rawType)) {
    output.type = rawType;
  }
  if (typeof schema.description === 'string') output.description = schema.description;
  if (Array.isArray(schema.required)) output.required = schema.required;
  if (schema.properties && typeof schema.properties === 'object') {
    output.properties = Object.fromEntries(
      Object.entries(schema.properties as Record<string, unknown>).map(([key, value]) => [
        key,
        value && typeof value === 'object' ? geminiSchema(value as Record<string, unknown>) : value,
      ]),
    );
  }
  if (schema.items && typeof schema.items === 'object') {
    output.items = geminiSchema(schema.items as Record<string, unknown>);
  }
  return output;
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
  let toolCalls: ProviderToolCall[] = [];
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;

  if (definition.protocol === 'anthropic') {
    const anthropicMessages: Array<{ role: 'user' | 'assistant'; content: any }> = [];
    for (const message of options.messages) {
      if (message.role === 'tool') {
        const toolResult = {
          type: 'tool_result',
          tool_use_id: message.toolCallId || '',
          content: message.content,
        };
        const previous = anthropicMessages[anthropicMessages.length - 1];
        if (previous?.role === 'user' && Array.isArray(previous.content)
          && previous.content.every((part: any) => part.type === 'tool_result')) {
          previous.content.push(toolResult);
        } else {
          anthropicMessages.push({ role: 'user', content: [toolResult] });
        }
        continue;
      }
      if (message.role === 'assistant' && message.toolCalls?.length) {
        anthropicMessages.push({
          role: 'assistant',
          content: [
            ...(message.content ? [{ type: 'text', text: message.content }] : []),
            ...message.toolCalls.map((call) => ({
              type: 'tool_use', id: call.id, name: call.name, input: call.arguments,
            })),
          ],
        });
        continue;
      }
      anthropicMessages.push({ role: message.role, content: message.content });
    }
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
        messages: anthropicMessages,
        ...(options.tools?.length ? {
          tools: options.tools.map((tool) => ({
            name: tool.function.name,
            description: tool.function.description,
            input_schema: tool.function.parameters,
          })),
        } : {}),
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.4,
      }),
    }, timeoutMs);
    if (Array.isArray(data.content)) {
      text = data.content.filter((part: any) => part.type === 'text').map((part: any) => part.text).join('\n');
      toolCalls = data.content.filter((part: any) => part.type === 'tool_use').map((part: any) => ({
        id: String(part.id || `tool_${toolCalls.length}`),
        name: String(part.name || ''),
        arguments: parseToolArguments(part.input),
      }));
    }
    inputTokens = data.usage?.input_tokens;
    outputTokens = data.usage?.output_tokens;
  } else if (definition.protocol === 'gemini') {
    const contents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
    for (const message of options.messages) {
      if (message.role === 'tool') {
        const functionResponse = {
          functionResponse: {
            name: message.name || 'backend_tool',
            response: { result: message.content },
          },
        };
        const previous = contents[contents.length - 1];
        if (previous?.role === 'user'
          && previous.parts.every((part: any) => Boolean(part.functionResponse))) {
          previous.parts.push(functionResponse);
        } else {
          contents.push({ role: 'user', parts: [functionResponse] });
        }
        continue;
      }
      if (message.role === 'assistant' && message.toolCalls?.length) {
        contents.push({
          role: 'model',
          parts: message.toolCalls.map((call) => ({
            functionCall: { name: call.name, args: call.arguments },
          })),
        });
        continue;
      }
      contents.push({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }],
      });
    }
    const data = await requestJson(
      `${definition.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.system }] },
          contents,
          ...(options.tools?.length ? {
            tools: [{
              functionDeclarations: options.tools.map((tool) => ({
                name: tool.function.name,
                description: tool.function.description,
                parameters: geminiSchema(tool.function.parameters),
              })),
            }],
          } : {}),
          generationConfig: {
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxTokens ?? 4096,
          },
        }),
      },
      timeoutMs,
    );
    const parts = data.candidates?.[0]?.content?.parts || [];
    text = parts.filter((part: any) => typeof part.text === 'string').map((part: any) => part.text).join('');
    toolCalls = parts.filter((part: any) => part.functionCall).map((part: any, index: number) => ({
      id: `gemini_tool_${index}_${Date.now()}`,
      name: String(part.functionCall.name || ''),
      arguments: parseToolArguments(part.functionCall.args),
    }));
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
    const normalizedMessages = options.messages.map((message) => {
      if (message.role === 'assistant' && message.toolCalls?.length) {
        return {
          role: 'assistant',
          content: message.content || null,
          tool_calls: message.toolCalls.map((call) => ({
            id: call.id,
            type: 'function',
            function: { name: call.name, arguments: JSON.stringify(call.arguments) },
          })),
        };
      }
      if (message.role === 'tool') {
        return { role: 'tool', tool_call_id: message.toolCallId, name: message.name, content: message.content };
      }
      return { role: message.role, content: message.content };
    });
    const data = await requestJson(`${definition.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: options.system }, ...normalizedMessages],
        ...(options.tools?.length ? {
          tools: options.tools,
          tool_choice: 'auto',
        } : {}),
        temperature: options.temperature ?? 0.4,
        max_tokens: options.maxTokens ?? 4096,
      }),
    }, timeoutMs);
    const message = data.choices?.[0]?.message;
    text = typeof message?.content === 'string' ? message.content : '';
    toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls.map((call: any) => ({
      id: String(call.id || ''),
      name: String(call.function?.name || ''),
      arguments: parseToolArguments(call.function?.arguments),
    })) : [];
    inputTokens = data.usage?.prompt_tokens;
    outputTokens = data.usage?.completion_tokens;
  }

  if (!text.trim() && toolCalls.length === 0) {
    throw new Error(`${definition.label} returned an empty response.`);
  }
  return {
    provider: definition.id,
    model,
    text,
    toolCalls,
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

/** Restrict provider-visible functions to a skill's explicit allowlist. Missing means none. */
export function filterProviderToolsForAllowlist(
  tools: ProviderTool[],
  allowedToolNames?: readonly string[],
): ProviderTool[] {
  const allowed = new Set(allowedToolNames ?? []);
  return tools.filter((tool) => allowed.has(tool.function.name));
}
