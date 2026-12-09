import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { getChatGptAccessToken } from '../src/chatgpt-auth.ts';
import { createResponsesClient } from '../src/responses.ts';

const modelDiscovery = () => Response.json({ models: [
  { slug: 'gpt-fictional', visibility: 'list' },
  { slug: 'gpt-6.2-sol', visibility: 'list' },
] });

function stream(...events: Record<string, unknown>[]) {
  const source = events.map((event) => `data: ${JSON.stringify(event)}\r\n\r\n`).join('');
  const bytes = new TextEncoder().encode(source);
  return new Response(new ReadableStream({
    start(controller) {
      for (let offset = 0; offset < bytes.length; offset += 7) {
        controller.enqueue(bytes.subarray(offset, offset + 7));
      }
      controller.close();
    },
  }));
}

test('uses GPT-6.2 Sol at low effort for one non-stored streaming inference request', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(modelDiscovery())
    .mockResolvedValueOnce(stream({ type: 'response.output_text.delta', delta: 'Résumé ' },
      { type: 'response.output_text.delta', delta: 'ready' }, { type: 'response.completed' }));
  const client = createResponsesClient(async () => 'fictional-token', request);

  expect(await client.complete('Select evidence.', 'Full input')).toBe('Résumé ready');
  expect(request.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual(['/v1/models', '/v1/responses']);
  const [, options] = request.mock.calls[1];
  expect(options?.headers).toMatchObject({ Authorization: 'Bearer fictional-token' });
  expect(JSON.parse(String(options?.body))).toEqual({
    model: 'gpt-6.2-sol',
    reasoning: { effort: 'low' },
    instructions: 'Select evidence.',
    input: [{ role: 'user', content: 'Full input' }],
    store: false,
    stream: true,
  });
});

test('stops before inference when GPT-6.2 Sol is unavailable on the connection', async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ models: [
    { slug: 'gpt-fictional', visibility: 'list' },
    { slug: 'gpt-6.2-sol', visibility: 'hidden' },
  ] }));
  const client = createResponsesClient(async () => 'fictional-token', request);

  await expect(client.complete('Select evidence.', 'Full input'))
    .rejects.toThrow('GPT-6.2 Sol is unavailable on this ChatGPT connection.');
  expect(request).toHaveBeenCalledOnce();
});

test('identifies a model lookup timeout before sending a matching request', async () => {
  const request = vi.fn<typeof fetch>().mockRejectedValue(new DOMException('Fictional timeout', 'TimeoutError'));
  const client = createResponsesClient(async () => 'fictional-token', request);

  await expect(client.complete('Select evidence.', 'Full input'))
    .rejects.toThrow('Timed out trying to look up eligible GPT models.');
  expect(request).toHaveBeenCalledOnce();
});

test.each([
  { type: 'response.incomplete' },
  { type: 'response.failed' },
  { type: 'response.output_text.delta', delta: 'partial' },
])('fails without retrying if output does not complete ($type)', async (event) => {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(modelDiscovery()).mockResolvedValueOnce(stream(event));
  const client = createResponsesClient(async () => 'fictional-token', request);
  await expect(client.complete('Select evidence.', 'Full input')).rejects.toThrow(/model response/i);
  expect(request).toHaveBeenCalledTimes(2);
});

test('classifies unavailable plan usage from a failed response event', async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(modelDiscovery()).mockResolvedValueOnce(stream({
    type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } },
  }));
  await expect(createResponsesClient(async () => 'fictional-token', request).complete('Select.', 'Input'))
    .rejects.toThrow('ChatGPT plan usage is unavailable');
  expect(request).toHaveBeenCalledTimes(2);
});

test('refreshes an expired connection once and stores the new rotating credentials together', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cvoptimizer-refresh-'));
  const path = join(directory, 'connection.json');
  const scopes = ['resource.invoke', 'chatgpt.tokens.use.direct'];
  try {
    await writeFile(path, JSON.stringify({
      clientId: 'oaiapp_fictional', subject: 'fixture', accessToken: 'expired-token',
      refreshToken: 'old-refresh-token', idToken: 'verified-token', scopes, expiresAt: 0,
    }), { mode: 0o600 });
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      access_token: 'new-access-token', refresh_token: 'new-refresh-token', token_type: 'Bearer',
      expires_in: 3600, scope: scopes.join(' '),
    }));
    const now = () => 1_000_000;
    expect(await getChatGptAccessToken(directory, { request, now })).toBe('new-access-token');
    expect(await getChatGptAccessToken(directory, { request, now })).toBe('new-access-token');
    expect(request).toHaveBeenCalledOnce();
    const [, options] = request.mock.calls[0];
    const form = options?.body as URLSearchParams;
    expect(form.get('grant_type')).toBe('refresh_token');
    expect(form.get('client_id')).toBe('oaiapp_fictional');
    expect(form.get('refresh_token')).toBe('old-refresh-token');
    expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({
      accessToken: 'new-access-token', refreshToken: 'new-refresh-token', expiresAt: now() + 3_600_000,
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
