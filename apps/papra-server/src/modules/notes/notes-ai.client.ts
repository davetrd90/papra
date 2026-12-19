import { normalizeAiBaseUrl } from './notes-ai.models';

export type KeepsakeAiSettings = {
  baseUrl?: string;
  apiKey?: string;
  model: string;
  whisperModel: string;
  timeoutMs: number;
};

export type KeepsakeAiStatus = {
  configured: boolean;
  online: boolean;
  chat: boolean;
  transcription: boolean;
  model: string;
  whisperModel: string;
  models: string[];
};

const offlineStatus = (settings: KeepsakeAiSettings, configured: boolean): KeepsakeAiStatus => ({
  configured,
  online: false,
  chat: false,
  transcription: false,
  model: settings.model,
  whisperModel: settings.whisperModel,
  models: [],
});

export function createKeepsakeAiClient({
  settings,
  fetchImpl = fetch,
}: {
  settings: KeepsakeAiSettings;
  fetchImpl?: typeof fetch;
}) {
  const baseUrl = normalizeAiBaseUrl(settings.baseUrl);

  async function request(path: string, init: RequestInit, timeoutMs = settings.timeoutMs) {
    if (!baseUrl) {
      return undefined;
    }

    const headers = new Headers(init.headers);

    if (settings.apiKey) {
      headers.set('Authorization', `Bearer ${settings.apiKey}`);
    }

    return fetchImpl(`${baseUrl}${path}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
  }

  return {
    async status(): Promise<KeepsakeAiStatus> {
      if (!baseUrl) {
        return offlineStatus(settings, false);
      }

      try {
        const response = await request('/health', { method: 'GET' }, Math.min(settings.timeoutMs, 4_000));

        if (!response?.ok) {
          return offlineStatus(settings, true);
        }

        const body = (await response.json()) as {
          ok?: boolean;
          ollama?: boolean;
          whisper?: boolean;
          models?: unknown;
        };
        const models = Array.isArray(body.models)
          ? body.models.filter((model): model is string => typeof model === 'string')
          : [];

        return {
          configured: true,
          online: body.ok === true && (body.ollama === true || body.whisper === true),
          chat: body.ollama === true,
          transcription: body.whisper === true,
          model: settings.model,
          whisperModel: settings.whisperModel,
          models,
        };
      } catch {
        return offlineStatus(settings, true);
      }
    },

    async complete(messages: { role: 'system' | 'user' | 'assistant'; content: string }[]) {
      try {
        const response = await request('/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: settings.model,
            messages,
            temperature: 0.2,
            max_tokens: 1_200,
          }),
        });

        if (!response?.ok) {
          return undefined;
        }

        const body = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const content = body.choices?.[0]?.message?.content?.trim();
        return content || undefined;
      } catch {
        return undefined;
      }
    },

    async transcribe(file: File) {
      try {
        const body = new FormData();
        body.append('file', file, file.name);
        body.append('model', settings.whisperModel);
        const response = await request('/v1/audio/transcriptions', { method: 'POST', body });

        if (!response?.ok) {
          return undefined;
        }

        const payload = (await response.json()) as { text?: string; language?: string };

        if (!payload.text?.trim()) {
          return undefined;
        }

        return { text: payload.text.trim(), language: payload.language };
      } catch {
        return undefined;
      }
    },
  };
}
