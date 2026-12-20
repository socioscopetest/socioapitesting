import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertOpenAIConfigured,
  DEFAULT_OPENAI_MODEL,
  generateOpenAIJson,
  getOpenAIModel,
  OpenAIApiError,
} from './openai';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('shared OpenAI Responses client', () => {
  it('uses the selected default model and validates overrides', () => {
    vi.stubEnv('OPENAI_MODEL', '');
    expect(getOpenAIModel()).toBe(DEFAULT_OPENAI_MODEL);
    vi.stubEnv('OPENAI_MODEL', 'gpt-custom-model');
    expect(getOpenAIModel()).toBe('gpt-custom-model');
    vi.stubEnv('OPENAI_MODEL', 'invalid model name');
    expect(() => getOpenAIModel()).toThrow('OPENAI_MODEL tidak valid');
  });

  it('requires a server-side API key', () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    expect(() => assertOpenAIConfigured()).toThrow('OPENAI_API_KEY');
  });

  it('sends a stateless Responses API request with strict JSON Schema', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    vi.stubEnv('OPENAI_MODEL', 'gpt-6.3-astra');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: 'resp_test',
      status: 'completed',
      model: 'gpt-6.3-astra',
      output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"ok":true}', annotations: [] }] }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const schema = {
      type: 'object',
      properties: { ok: { type: 'boolean' } },
      required: ['ok'],
      additionalProperties: false,
    };
    const result = await generateOpenAIJson<{ ok: boolean }>({
      prompt: 'Return JSON.',
      systemInstruction: 'Be concise.',
      schemaName: 'test_result',
      schema,
      maxOutputTokens: 128,
    });

    expect(result).toEqual({ data: { ok: true }, model: 'gpt-6.3-astra' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-key');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      model: 'gpt-6.3-astra',
      instructions: 'Be concise.',
      input: 'Return JSON.',
      max_output_tokens: 128,
      store: false,
      text: { format: { type: 'json_schema', name: 'test_result', strict: true, schema } },
    });
  });

  it('handles provider errors without exposing credentials', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { message: 'Rate limit exceeded' },
    }), { status: 429 })));
    await expect(generateOpenAIJson({
      prompt: 'Test.',
      systemInstruction: 'Test.',
      schemaName: 'test_result',
      schema: {},
    })).rejects.toMatchObject({
      constructor: OpenAIApiError,
      status: 429,
      providerMessage: 'Rate limit exceeded',
    });
  });

  it('rejects incomplete responses', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 'incomplete',
      incomplete_details: { reason: 'max_output_tokens' },
    }), { status: 200 })));
    await expect(generateOpenAIJson({
      prompt: 'Test.',
      systemInstruction: 'Test.',
      schemaName: 'test_result',
      schema: {},
    })).rejects.toThrow('belum menyelesaikan generasi');
  });
});
