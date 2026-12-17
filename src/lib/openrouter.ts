export interface OpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string;
    completion?: string;
    image?: string;
  };
}

export interface OpenRouterContentPart {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}

export interface OpenRouterRequestMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | OpenRouterContentPart[];
}

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';

export const LS_OPENROUTER_KEY = 'deskkit-openrouter-key';
export const LS_OPENROUTER_MODEL = 'deskkit-openrouter-model';
export const LS_OPENROUTER_VISION_MODEL = 'deskkit-openrouter-vision-model';
export const LS_OPENROUTER_FAV_MODELS = 'deskkit-openrouter-fav-models';
export const LS_OPENROUTER_MODELS_CACHE = 'deskkit-openrouter-models-cache';
export const LS_OPENROUTER_SYSTEM_PROMPT = 'deskkit-openrouter-system-prompt';
export const LS_OPENROUTER_TEMP = 'deskkit-openrouter-temperature';

const CACHE_TTL_MS = 30 * 60 * 1000;

export const FALLBACK_OPENROUTER_MODELS: OpenRouterModel[] = [
  {
    id: 'openrouter/free',
    name: 'OpenRouter: Free Models Router',
    context_length: 128000,
    architecture: { input_modalities: ['text', 'image'] },
    pricing: { prompt: '0', completion: '0' },
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    name: 'Meta: Llama 3.3 70B Instruct (free)',
    context_length: 131072,
    architecture: { input_modalities: ['text'] },
    pricing: { prompt: '0', completion: '0' },
  },
  {
    id: 'google/gemma-3-27b-it:free',
    name: 'Google: Gemma 3 27B (free)',
    context_length: 131072,
    architecture: { input_modalities: ['text', 'image'] },
    pricing: { prompt: '0', completion: '0' },
  },
  {
    id: 'qwen/qwen-2.5-72b-instruct:free',
    name: 'Qwen: Qwen2.5 72B Instruct (free)',
    context_length: 32768,
    architecture: { input_modalities: ['text'] },
    pricing: { prompt: '0', completion: '0' },
  },
  {
    id: 'deepseek/deepseek-r1-0528:free',
    name: 'DeepSeek: R1 (free)',
    context_length: 163840,
    architecture: { input_modalities: ['text'] },
    pricing: { prompt: '0', completion: '0' },
  },
  {
    id: 'mistralai/mistral-small-3.1-24b-instruct:free',
    name: 'Mistral: Mistral Small 3.1 24B (free)',
    context_length: 128000,
    architecture: { input_modalities: ['text', 'image'] },
    pricing: { prompt: '0', completion: '0' },
  },
];

export function isFreeModel(model: OpenRouterModel): boolean {
  if (model.id === 'openrouter/free' || model.id.endsWith(':free')) return true;
  if (!model.pricing) return false;
  const p = Number(model.pricing.prompt ?? '1');
  const c = Number(model.pricing.completion ?? '1');
  return p === 0 && c === 0;
}

export function isVisionModel(model: OpenRouterModel): boolean {
  if (model.id === 'openrouter/free') return true;
  const inputs = model.architecture?.input_modalities ?? [];
  if (inputs.some((m) => m.toLowerCase() === 'image')) return true;
  const mod = (model.architecture?.modality ?? '').toLowerCase();
  return mod.includes('image') || mod.includes('->text') && mod.startsWith('text+image');
}

export function formatContextLength(ctx?: number): string {
  if (!ctx || ctx <= 0) return '';
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(ctx % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (ctx >= 1000) return `${Math.round(ctx / 1000)}k ctx`;
  return `${ctx} ctx`;
}

export function formatModelPrice(model: OpenRouterModel): string {
  if (isFreeModel(model)) return 'Free';
  const promptPerToken = Number(model.pricing?.prompt ?? NaN);
  const completionPerToken = Number(model.pricing?.completion ?? NaN);
  if (Number.isNaN(promptPerToken) || Number.isNaN(completionPerToken)) return 'Paid';
  const pMil = promptPerToken * 1_000_000;
  const cMil = completionPerToken * 1_000_000;
  const fmt = (val: number) => (val < 0.01 ? val.toFixed(4) : val < 1 ? val.toFixed(2) : val.toFixed(2));
  return `$${fmt(pMil)} / $${fmt(cMil)} per 1M`;
}

export function readCachedModels(): OpenRouterModel[] {
  try {
    const raw = localStorage.getItem(LS_OPENROUTER_MODELS_CACHE);
    if (!raw) return FALLBACK_OPENROUTER_MODELS;
    const parsed = JSON.parse(raw) as { fetchedAt?: number; models?: OpenRouterModel[] };
    if (Array.isArray(parsed.models) && parsed.models.length > 0) {
      return parsed.models;
    }
  } catch {
    // ignore malformed cache
  }
  return FALLBACK_OPENROUTER_MODELS;
}

export async function fetchAllOpenRouterModels(forceRefresh = false): Promise<OpenRouterModel[]> {
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(LS_OPENROUTER_MODELS_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw) as { fetchedAt?: number; models?: OpenRouterModel[] };
        if (
          parsed.fetchedAt &&
          Date.now() - parsed.fetchedAt < CACHE_TTL_MS &&
          Array.isArray(parsed.models) &&
          parsed.models.length > 0
        ) {
          return parsed.models;
        }
      }
    } catch {
      // continue to network fetch
    }
  }

  const res = await fetch(`${OPENROUTER_API_BASE}/models`);
  if (!res.ok) {
    throw new Error(`Could not fetch OpenRouter model catalog (${res.status}).`);
  }
  const json = (await res.json()) as { data?: OpenRouterModel[] };
  const rawList = Array.isArray(json.data) ? json.data : [];

  // Strip heavy unused fields so localStorage cache stays compact
  const compact: OpenRouterModel[] = rawList
    .filter((m) => Boolean(m?.id))
    .map((m) => ({
      id: m.id,
      name: m.name,
      context_length: m.context_length,
      architecture: m.architecture
        ? {
            modality: m.architecture.modality,
            input_modalities: m.architecture.input_modalities,
          }
        : undefined,
      pricing: m.pricing
        ? {
            prompt: m.pricing.prompt,
            completion: m.pricing.completion,
          }
        : undefined,
    }));

  // Ensure openrouter/free router is always present
  if (!compact.some((m) => m.id === DEFAULT_OPENROUTER_MODEL)) {
    compact.unshift(FALLBACK_OPENROUTER_MODELS[0]);
  }

  // Sort: auto router first, then free models alphabetically, then paid models alphabetically
  compact.sort((a, b) => {
    if (a.id === DEFAULT_OPENROUTER_MODEL) return -1;
    if (b.id === DEFAULT_OPENROUTER_MODEL) return 1;
    const aFree = isFreeModel(a);
    const bFree = isFreeModel(b);
    if (aFree !== bFree) return aFree ? -1 : 1;
    return (a.name || a.id).localeCompare(b.name || b.id);
  });

  try {
    localStorage.setItem(
      LS_OPENROUTER_MODELS_CACHE,
      JSON.stringify({ fetchedAt: Date.now(), models: compact })
    );
  } catch {
    // ignore storage quota errors
  }

  return compact;
}

export async function verifyOpenRouterKey(apiKey: string): Promise<{
  label?: string;
  isFreeTier?: boolean;
  limitRemaining?: number | null;
}> {
  const res = await fetch(`${OPENROUTER_API_BASE}/auth/key`, {
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
    },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? 'Invalid OpenRouter API key.'
        : `Key check failed (${res.status}).`
    );
  }
  const data = (await res.json()) as {
    data?: {
      label?: string;
      is_free_tier?: boolean;
      limit_remaining?: number | null;
    };
  };
  return {
    label: data.data?.label,
    isFreeTier: data.data?.is_free_tier,
    limitRemaining: data.data?.limit_remaining ?? null,
  };
}

function formatOpenRouterError(status: number, rawMessage?: string): string {
  const msg = rawMessage || `OpenRouter request failed (${status})`;
  if (status === 401) return 'Invalid or expired OpenRouter API key. Check your key in AI Settings.';
  if (status === 402) {
    return `${msg} — Tip: switch to a Free model or "openrouter/free" to run without credits.`;
  }
  if (status === 429) {
    return `${msg} — Rate limit reached on this model. Try again shortly or pick another free model.`;
  }
  return msg;
}

export async function streamOpenRouterChat(params: {
  apiKey: string;
  model: string;
  messages: OpenRouterRequestMessage[];
  temperature?: number;
  signal?: AbortSignal;
  onToken?: (accumulatedText: string) => void;
}): Promise<string> {
  const { apiKey, model, messages, temperature = 0.7, signal, onToken } = params;

  const response = await fetch(`${OPENROUTER_API_BASE}/chat/completions`, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://deskkit.local',
      'X-Title': 'DeskKit AI',
    },
    body: JSON.stringify({
      model: model.trim() || DEFAULT_OPENROUTER_MODEL,
      messages,
      temperature,
      stream: true,
    }),
  });

  if (!response.ok) {
    let errMsg: string | undefined;
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      errMsg = errJson?.error?.message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(formatOpenRouterError(response.status, errMsg));
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.body || contentType.includes('application/json')) {
    const data = (await response.json()) as {
      choices?: { message?: { content?: string | unknown[] } }[];
      error?: { message?: string };
    };
    if (data.error?.message) throw new Error(data.error.message);
    const content = data.choices?.[0]?.message?.content;
    const text =
      typeof content === 'string'
        ? content
        : Array.isArray(content)
          ? content
              .map((part) =>
                typeof part === 'object' && part !== null && 'text' in part
                  ? String((part as { text?: unknown }).text ?? '')
                  : ''
              )
              .join('')
          : '';
    if (!text) throw new Error('The model returned an empty response.');
    onToken?.(text);
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(':')) continue;
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payload) as {
          error?: { message?: string };
          choices?: { delta?: { content?: string }; message?: { content?: string } }[];
        };
        if (parsed.error?.message) {
          throw new Error(parsed.error.message);
        }
        const delta =
          parsed.choices?.[0]?.delta?.content ??
          parsed.choices?.[0]?.message?.content ??
          '';
        if (delta) {
          accumulated += delta;
          onToken?.(accumulated);
        }
      } catch (err) {
        if (err instanceof Error && err.message && !err.message.includes('JSON')) {
          throw err;
        }
      }
    }
  }

  if (!accumulated.trim()) {
    throw new Error('The model returned an empty response.');
  }

  return accumulated;
}
