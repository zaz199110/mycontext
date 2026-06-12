import type { AppConfig } from '@mycontext/shared';

export interface LlmMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | LlmContentPart[];
}

export type LlmContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

function isAnthropic(baseUrl: string): boolean {
  return baseUrl.includes('anthropic');
}

/** MiMo / Token Plan 端点（tp- Key，鉴权用 api-key 而非 x-api-key） */
function isMimoEndpoint(baseUrl: string): boolean {
  return baseUrl.includes('xiaomimimo.com');
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

function openaiChatUrl(baseUrl: string): string {
  const base = normalizeBaseUrl(baseUrl);
  // Token Plan OpenAI: https://token-plan-cn.xiaomimimo.com/v1 → .../v1/chat/completions
  if (base.endsWith('/v1')) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}

function anthropicAuthHeaders(baseUrl: string, apiKey: string): Record<string, string> {
  if (isMimoEndpoint(baseUrl)) {
    return {
      'Content-Type': 'application/json',
      'api-key': apiKey,
      Authorization: `Bearer ${apiKey}`,
    };
  }
  return {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };
}

function anthropicRequestBody(
  config: AppConfig,
  system: string | undefined,
  messages: unknown[],
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: config.llm.model,
    max_tokens: 8192,
    system,
    messages,
  };
  if (isMimoEndpoint(config.llm.baseUrl)) {
    body.thinking = { type: 'disabled' };
  }
  return body;
}

async function chatOpenAI(
  config: AppConfig,
  apiKey: string,
  messages: LlmMessage[],
  jsonMode: boolean,
): Promise<string> {
  const url = openaiChatUrl(config.llm.baseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: config.llm.model,
      messages,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`LLM error ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
  return data.choices[0]?.message?.content ?? '';
}

async function chatAnthropic(
  config: AppConfig,
  apiKey: string,
  messages: LlmMessage[],
): Promise<string> {
  const url = `${normalizeBaseUrl(config.llm.baseUrl)}/v1/messages`;
  const system = messages.find((m) => m.role === 'system');
  const userMessages = messages.filter((m) => m.role !== 'system');

  const anthropicMessages = userMessages.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content:
      typeof m.content === 'string'
        ? m.content
        : m.content.map((p) => {
            if (p.type === 'text') return { type: 'text', text: p.text };
            return {
              type: 'image',
              source: {
                type: 'base64',
                media_type: p.image_url.url.split(';')[0].replace('data:', ''),
                data: p.image_url.url.split(',')[1],
              },
            };
          }),
  }));

  const res = await fetch(url, {
    method: 'POST',
    headers: anthropicAuthHeaders(config.llm.baseUrl, apiKey),
    body: JSON.stringify(
      anthropicRequestBody(
        config,
        typeof system?.content === 'string' ? system.content : undefined,
        anthropicMessages,
      ),
    ),
  });
  if (!res.ok) {
    throw new Error(`LLM error ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as {
    content: Array<{ type: string; text?: string; thinking?: string }>;
  };
  const textParts = data.content.filter((c) => c.type === 'text').map((c) => c.text ?? '');
  if (textParts.length > 0) return textParts.join('\n');
  // mimo 等模型可能只返回 thinking 块（token 不足时）
  const thinking = data.content.find((c) => c.type === 'thinking')?.thinking ?? '';
  return thinking;
}

export async function llmChat(
  config: AppConfig,
  apiKey: string,
  messages: LlmMessage[],
  jsonMode = false,
): Promise<string> {
  const raw = isAnthropic(config.llm.baseUrl)
    ? await chatAnthropic(config, apiKey, messages)
    : await chatOpenAI(config, apiKey, messages, jsonMode);

  return extractJson(raw);
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) return fence[1].trim();
  return trimmed;
}

export async function testLlmConnection(config: AppConfig, apiKey: string): Promise<boolean> {
  const reply = await llmChat(
    config,
    apiKey,
    [{ role: 'user', content: 'Reply with exactly: OK' }],
    false,
  );
  return reply.toLowerCase().includes('ok');
}

/** 默认 context 字符估算；70% 阈值 */
export const DEFAULT_CONTEXT_CHARS = 100_000;
export const CHUNK_THRESHOLD_CHARS = Math.floor(DEFAULT_CONTEXT_CHARS * 0.7);

export function splitIntoChunks(text: string, maxChars = CHUNK_THRESHOLD_CHARS): string[] {
  if (text.length <= maxChars) return [text];

  const sections = text.split(/(?=^#{1,2}\s)/m).filter(Boolean);
  if (sections.length > 1) {
    const chunks: string[] = [];
    let buf = '';
    for (const sec of sections) {
      if ((buf + sec).length > maxChars && buf) {
        chunks.push(buf);
        buf = sec;
      } else {
        buf += sec;
      }
    }
    if (buf) chunks.push(buf);
    if (chunks.every((c) => c.length <= maxChars)) return chunks;
  }

  const chunks: string[] = [];
  const overlap = 500;
  for (let i = 0; i < text.length; i += maxChars - overlap) {
    chunks.push(text.slice(i, i + maxChars));
  }
  return chunks;
}
