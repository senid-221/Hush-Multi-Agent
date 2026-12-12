import { GoogleGenAI } from '@google/genai';
import { getSystemConfig } from './monitoring.ts';

export type ProviderId = 'gemini' | 'openai';

export interface ProviderStatus {
  activeProvider: ProviderId;
  providers: Array<{
    id: ProviderId;
    label: string;
    configured: boolean;
    models: string[];
  }>;
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isOpenAIConfigured(): boolean {
  const key = process.env.OPENAI_API_KEY?.trim();
  return Boolean(key && key.startsWith('sk-'));
}

export function getProviderStatus(): ProviderStatus {
  const cfg = getSystemConfig();
  const hasGemini = Boolean(getGeminiClient());
  const hasOpenAI = isOpenAIConfigured();
  const effective: ProviderId =
    cfg.activeProvider === 'openai' && hasOpenAI ? 'openai' : 'gemini';

  return {
    activeProvider: effective,
    providers: [
      {
        id: 'gemini',
        label: 'Gemini AI (Server-Side SDK)',
        configured: hasGemini,
        models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-embedding-2'],
      },
      {
        id: 'openai',
        label: 'OpenAI API (Configurable Adapter)',
        configured: hasOpenAI,
        models: ['gpt-4o-mini', 'gpt-4o'],
      },
    ],
  };
}

export function resolveModelName(modelChoice?: string): string {
  if (modelChoice === 'hush-mini') {
    return 'gemini-3.5-flash-lite';
  }
  return 'gemini-4-hydrogen';
}

export async function callOpenAIChatAdapter(params: {
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  model?: string;
}): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured on the server.');
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: params.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: params.systemInstruction },
        ...params.messages.map((m) => ({
          role: m.role,
          content: m.text,
        })),
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? '';
}

export async function generateEmbeddingVector(
  text: string
): Promise<number[] | null> {
  const ai = getGeminiClient();
  if (!ai) return null;
  try {
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: text.slice(0, 3500),
    });
    const values = res.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length > 0) {
      return values.slice(0, 768);
    }
    return null;
  } catch {
    return null;
  }
}
