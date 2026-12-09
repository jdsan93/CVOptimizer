import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { authorizeChatGpt } from '../src/chatgpt-auth.ts';

async function sandbox<T>(work: (directory: string) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), 'cvoptimizer-auth-'));
  try {
    return await work(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function mockedAuthorization(query = 'code=fictional-code&client_id=oaiapp_example',
  scopes = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct') {
  const redirectUri = 'http://127.0.0.1:12345/auth/callback';
  let complete!: (url: URL) => void;
  const callback = new Promise<URL>((resolve) => { complete = resolve; });
  const close = vi.fn();
  const listen = vi.fn(async () => ({ redirectUri, callback, close }));
  const openBrowser = vi.fn(async (url: URL) => {
    const state = url.searchParams.get('state');
    complete(new URL(`${redirectUri}?state=${state}&${query}`));
  });
  const request = vi.fn<typeof fetch>(async () => Response.json({
    id_token: 'fictional-id-token',
    access_token: 'fictional-access-token',
    refresh_token: 'fictional-refresh-token',
    token_type: 'Bearer',
    expires_in: 3600,
    scope: scopes,
  }));
  const verifyIdentity = vi.fn(async () => ({ subject: 'fictional-account' }));
  return { listen, openBrowser, request, verifyIdentity, close };
}

test('registers through browser consent and reuses the protected signed-in connection', async () => {
  await sandbox(async (directory) => {
    const dependencies = mockedAuthorization();
    const connection = await authorizeChatGpt(directory, dependencies);
    const [url] = dependencies.openBrowser.mock.calls[0];
    expect(url.origin).toBe('https://auth.openai.com');
    expect(url.searchParams.get('client_id')).toBe('dynamic_agent_client');
    expect(url.searchParams.get('ext_agent_host_id')).toMatch(/^urn:uuid:/);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const body = dependencies.request.mock.calls[0][1]?.body as URLSearchParams;
    expect(body.get('redirect_uri')).toBe(url.searchParams.get('redirect_uri'));
    expect(body.get('client_id')).toBe('oaiapp_example');
    expect(body.get('code_verifier')).not.toBe(url.searchParams.get('code_challenge'));
    expect(dependencies.verifyIdentity).toHaveBeenCalledWith('fictional-id-token', 'oaiapp_example', url.searchParams.get('nonce'));
    expect(dependencies.close).toHaveBeenCalledOnce();
    const path = join(directory, 'connection.json');
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({ subject: 'fictional-account' });
    expect((await authorizeChatGpt(directory, dependencies)).accessToken).toBe(connection.accessToken);
    expect(dependencies.openBrowser).toHaveBeenCalledOnce();
  });
});

test('denial or mismatched callback state prevents token exchange', async () => {
  for (const query of ['error=access_denied', 'code=fictional-code&state=wrong']) {
    await sandbox(async (directory) => {
      const dependencies = mockedAuthorization(query);
      await expect(authorizeChatGpt(directory, dependencies)).rejects.toThrow(/declined|invalid/);
      expect(dependencies.request).not.toHaveBeenCalled();
      await expect(stat(join(directory, 'connection.json'))).rejects.toMatchObject({ code: 'ENOENT' });
    });
  }
});

test('an identity-only grant or revoked credential cannot be used for plan access', async () => {
  await sandbox(async (directory) => {
    const dependencies = mockedAuthorization(undefined, 'openid profile email');
    await expect(authorizeChatGpt(directory, dependencies)).rejects.toThrow(/plan usage/);
    await expect(stat(join(directory, 'connection.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
  await sandbox(async (directory) => {
    const dependencies = mockedAuthorization();
    dependencies.request.mockResolvedValue(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(authorizeChatGpt(directory, dependencies)).rejects.toThrow(/authorization grant/);
    expect(dependencies.verifyIdentity).not.toHaveBeenCalled();
  });
});
