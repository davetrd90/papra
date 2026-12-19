import { describe, expect, test } from 'vitest';
import { createKeepsakeAiClient } from './notes-ai.client';

const settings = {
  baseUrl: 'http://10.0.0.232:11435/',
  apiKey: 'secret',
  model: 'qwen2.5:7b',
  whisperModel: 'whisper-1',
  timeoutMs: 1_000,
};

describe('keepsake ai client', () => {
  test('reports the helper as offline when the base url is unset, without calling the network', async () => {
    const client = createKeepsakeAiClient({
      settings: { ...settings, baseUrl: undefined },
      fetchImpl: async () => {
        throw new Error('should not be called');
      },
    });

    await expect(client.status()).resolves.toMatchObject({ configured: false, online: false });
    await expect(client.complete([{ role: 'user', content: 'hello' }])).resolves.toBeUndefined();
  });

  test('returns a clean offline status when the Mac mini does not answer', async () => {
    const client = createKeepsakeAiClient({
      settings,
      fetchImpl: async () => {
        throw new Error('connect EHOSTUNREACH');
      },
    });

    await expect(client.status()).resolves.toMatchObject({
      configured: true,
      online: false,
      chat: false,
      transcription: false,
    });
  });

  test('sends the bearer token and reads a chat completion', async () => {
    const calls: { url: string; authorization: string | null }[] = [];
    const client = createKeepsakeAiClient({
      settings,
      fetchImpl: async (url, init) => {
        calls.push({
          url: String(url),
          authorization: new Headers(init?.headers).get('authorization'),
        });
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '  A tidy note.  ' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });

    await expect(client.complete([{ role: 'user', content: 'note' }])).resolves.toBe('A tidy note.');
    expect(calls[0]).toEqual({
      url: 'http://10.0.0.232:11435/v1/chat/completions',
      authorization: 'Bearer secret',
    });
  });
});
