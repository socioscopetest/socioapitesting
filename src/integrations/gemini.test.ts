import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertGeminiConfigured, DEFAULT_GEMINI_MODEL, generateGeminiText, getGeminiModel, GeminiApiError } from './gemini';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('shared Gemini Interactions client', () => {
  it('uses the shared default model and validates an environment override', () => {
    vi.stubEnv('GEMINI_MODEL', '');
    expect(getGeminiModel()).toBe(DEFAULT_GEMINI_MODEL);
    vi.stubEnv('GEMINI_MODEL', 'gemini-custom-model');
    expect(getGeminiModel()).toBe('gemini-custom-model');
    vi.stubEnv('GEMINI_MODEL', 'invalid model name');
    expect(() => getGeminiModel()).toThrow('GEMINI_MODEL tidak valid');
  });

  it('requires a server-side API key', () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    expect(() => assertGeminiConfigured()).toThrow('GEMINI_API_KEY');
  });

  it('sends stateless Interactions requests and extracts output_text', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: 'test-interaction',
      status: 'completed',
      output_text: '{"ok":true}',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateGeminiText({
      prompt: 'Return JSON.',
      systemInstruction: 'Be concise.',
      maxOutputTokens: 128,
    });

    expect(result).toEqual({ text: '{"ok":true}', model: 'gemini-3.5-flash-lite' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('x-goog-api-key')).toBe('test-key');
    const requestBody = JSON.parse(String(init.body));
    expect(requestBody).toMatchObject({
      model: 'gemini-3.5-flash-lite',
      input: 'Return JSON.',
      system_instruction: 'Be concise.',
      response_format: [{ type: 'text', mime_type: 'application/json' }],
      generation_config: { max_output_tokens: 128 },
      store: false,
    });
  });

  it('extracts text from model_output steps', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"topics":[]}' }] }],
    }), { status: 200 })));
    await expect(generateGeminiText({ prompt: 'Cluster.' })).resolves.toMatchObject({ text: '{"topics":[]}' });
  });

  it('returns a typed provider error without exposing credentials', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { message: 'Quota exceeded' },
    }), { status: 429 })));
    await expect(generateGeminiText({ prompt: 'Test.' })).rejects.toMatchObject({
      constructor: GeminiApiError,
      status: 429,
      providerMessage: 'Quota exceeded',
    });
  });
});
