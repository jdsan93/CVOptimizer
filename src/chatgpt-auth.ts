import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, mkdir, open as openFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import openBrowser from 'open';
import { z } from 'zod';
import type { ProgressReporter } from './progress.ts';

const issuer = 'https://auth.openai.com';
const authorizationUrl = `${issuer}/api/accounts/authorize`;
const tokenUrl = `${issuer}/api/accounts/oauth/token`;
const callbackPath = '/auth/callback';
const planScopes = ['resource.invoke', 'chatgpt.tokens.use.direct'];
const allScopes = ['openid', 'profile', 'email', 'offline_access', ...planScopes];
export const chatGptResource = 'https://api.openai.com/v1';

const nonempty = z.string().min(1);
const tokenSchema = z.object({
  access_token: nonempty,
  refresh_token: nonempty.optional(),
  id_token: nonempty.optional(),
  token_type: z.string().regex(/^bearer$/i),
  expires_in: z.number().positive().finite(),
  scope: nonempty,
});
const connectionSchema = z.object({
  clientId: nonempty,
  subject: nonempty,
  accessToken: nonempty,
  refreshToken: nonempty.optional(),
  idToken: nonempty,
  expiresAt: z.number().finite(),
  scopes: z.array(nonempty),
});

export type ChatGptConnection = z.infer<typeof connectionSchema>;
export class AuthorizationError extends Error {}

interface CallbackListener {
  redirectUri: string;
  callback: Promise<URL>;
  close: () => void;
}

interface Dependencies {
  listen: () => Promise<CallbackListener>;
  openBrowser: (url: URL) => Promise<unknown>;
  request: typeof fetch;
  verifyIdentity: (idToken: string, clientId: string, nonce: string) => Promise<{ subject: string }>;
  now: () => number;
  report?: ProgressReporter;
}

export async function listenForCallback(): Promise<CallbackListener> {
  let redirectUri = '';
  const { promise: callback, resolve, reject } = Promise.withResolvers<URL>();
  const server = createServer((request, response) => {
    let url: URL;
    try {
      url = new URL(request.url ?? '/', redirectUri);
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (request.method !== 'GET' || url.pathname !== callbackPath || url.origin !== new URL(redirectUri).origin) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Connection': 'close',
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    }).end('Return to your terminal to continue with CVOptimizer.', () => resolve(url));
  });

  await new Promise<void>((ready, failed) => {
    server.once('error', failed);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', failed);
      ready();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new AuthorizationError('Could not open the local browser callback.');
  }
  redirectUri = `http://127.0.0.1:${address.port}${callbackPath}`;
  server.on('error', () => reject(new AuthorizationError('The local browser callback failed.')));
  const timeout = setTimeout(() => reject(new AuthorizationError('ChatGPT sign-in timed out.')), 300_000);
  return {
    redirectUri,
    callback,
    close: () => {
      clearTimeout(timeout);
      server.close();
      server.closeAllConnections();
    },
  };
}

async function validateIdentity(idToken: string, clientId: string, nonce: string) {
  const metadata = await fetch(`${issuer}/.well-known/openid-configuration`, {
    redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
  if (!metadata.ok) throw new AuthorizationError('Could not verify the ChatGPT account.');
  const { jwks_uri: jwksUri } = z.object({ jwks_uri: z.url() }).parse(await metadata.json());
  const keyUrl = new URL(jwksUri);
  if (keyUrl.origin !== issuer) throw new AuthorizationError('Unexpected ChatGPT signing keys.');
  const { payload } = await jwtVerify(idToken, createRemoteJWKSet(keyUrl), {
    issuer, audience: clientId, requiredClaims: ['sub', 'exp', 'nonce'],
  });
  if (!payload.sub || payload.nonce !== nonce) throw new AuthorizationError('Invalid ChatGPT account identity.');
  return { subject: payload.sub };
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

async function readProtected(path: string): Promise<string | undefined> {
  try {
    const file = await openFile(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await file.stat();
      if (!stat.isFile() || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) {
        throw new AuthorizationError('The ChatGPT credential file needs owner-only permissions.');
      }
      return await file.readFile('utf8');
    } finally {
      await file.close();
    }
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return undefined;
    throw error;
  }
}

async function writeProtected(path: string, value: string, replace = true) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, value, { mode: 0o600, flag: 'wx' });
    if (replace) await rename(temporary, path);
    else await link(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function installationId(directory: string): Promise<string> {
  const path = join(directory, 'host-id');
  let existing = await readProtected(path);
  if (existing === undefined) {
    const id = `urn:uuid:${randomUUID()}`;
    try {
      await writeProtected(path, id, false);
      return id;
    } catch (error) {
      if (!hasCode(error, 'EEXIST')) throw error;
      existing = await readProtected(path);
    }
  }
  if (!existing || !/^urn:uuid:[0-9a-f-]{36}$/i.test(existing)) {
    throw new AuthorizationError('The stored ChatGPT installation ID is invalid.');
  }
  return existing;
}

export async function loadConnection(directory: string): Promise<ChatGptConnection | undefined> {
  const raw = await readProtected(join(directory, 'connection.json'));
  if (raw === undefined) return undefined;
  try {
    const connection = connectionSchema.parse(JSON.parse(raw));
    checkPlanScopes(connection.scopes);
    return connection;
  } catch (error) {
    if (error instanceof AuthorizationError) throw error;
    throw new AuthorizationError('The stored ChatGPT connection is invalid.');
  }
}

async function saveConnection(directory: string, connection: ChatGptConnection): Promise<void> {
  await writeProtected(join(directory, 'connection.json'), `${JSON.stringify(connection)}\n`);
}

function checkPlanScopes(scopes: readonly string[]) {
  if (!planScopes.every((scope) => scopes.includes(scope))) {
    throw new AuthorizationError('ChatGPT plan usage was not granted.');
  }
}

async function exchangeTokens(request: typeof fetch, fields: Record<string, string>) {
  const response = await request(tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({ ...fields, resource: chatGptResource }),
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new AuthorizationError('ChatGPT rejected the authorization grant.');
  const result = tokenSchema.safeParse(await response.json());
  if (!result.success) throw new AuthorizationError('ChatGPT returned an invalid authorization response.');
  const scopes = result.data.scope.split(/\s+/u);
  checkPlanScopes(scopes);
  return { ...result.data, scopes };
}

export async function authorizeChatGpt(directory: string, overrides: Partial<Dependencies> = {}): Promise<ChatGptConnection> {
  const dependencies: Dependencies = {
    listen: listenForCallback,
    openBrowser: (url) => openBrowser(url.href),
    request: fetch,
    verifyIdentity: validateIdentity,
    now: Date.now,
    ...overrides,
  };

  try {
    dependencies.report?.('Checking for a saved ChatGPT sign-in.');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const info = await lstat(directory);
    if (!info.isDirectory() || (process.platform !== 'win32' && (info.mode & 0o077) !== 0)) {
      throw new AuthorizationError('The ChatGPT credential directory needs owner-only permissions.');
    }
    const connection = await loadConnection(directory);
    if (connection) return connection;

    dependencies.report?.('Setting up the local callback for ChatGPT sign-in.');
    const hostId = await installationId(directory);
    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const listener = await dependencies.listen();
    try {
      const url = new URL(authorizationUrl);
      url.search = new URLSearchParams({
        client_id: 'dynamic_agent_client',
        agent_name_hint: 'CVOptimizer',
        ext_agent_host_id: hostId,
        response_type: 'code',
        redirect_uri: listener.redirectUri,
        scope: allScopes.join(' '),
        resource: chatGptResource,
        state,
        nonce,
        code_challenge_method: 'S256',
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      }).toString();
      dependencies.report?.('Opening your browser for ChatGPT sign-in. Approve CVOptimizer there to continue.');
      const [, callback] = await Promise.all([dependencies.openBrowser(url), listener.callback]);
      const params = callback.searchParams;
      if (params.getAll('state').length !== 1 || params.get('state') !== state) {
        throw new AuthorizationError('ChatGPT returned an invalid authorization callback.');
      }
      if (params.has('error')) throw new AuthorizationError('ChatGPT browser authorization was declined or unavailable.');

      const code = params.get('code');
      const clientId = params.get('client_id');
      if (!code || !clientId || clientId === 'dynamic_agent_client') {
        throw new AuthorizationError('ChatGPT did not complete registration.');
      }
      dependencies.report?.('Browser approval received. Exchanging the authorization grant with ChatGPT.');
      const tokens = await exchangeTokens(dependencies.request, {
        grant_type: 'authorization_code', client_id: clientId, code,
        code_verifier: verifier, redirect_uri: listener.redirectUri,
      });
      if (!tokens.id_token) throw new AuthorizationError('ChatGPT did not return a verifiable identity.');
      dependencies.report?.('Verifying the ChatGPT account.');
      const identity = await dependencies.verifyIdentity(tokens.id_token, clientId, nonce);
      const registered = {
        clientId,
        subject: identity.subject,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        idToken: tokens.id_token,
        expiresAt: dependencies.now() + tokens.expires_in * 1_000,
        scopes: tokens.scopes,
      };
      dependencies.report?.('Saving the ChatGPT sign-in locally.');
      await saveConnection(directory, registered);
      return registered;
    } finally {
      listener.close();
    }
  } catch (error) {
    if (error instanceof AuthorizationError) throw error;
    throw new AuthorizationError('Could not complete ChatGPT authorization.');
  }
}

export async function getChatGptAccessToken(
  directory: string,
  overrides: Partial<Dependencies> = {},
): Promise<string> {
  const now = overrides.now ?? Date.now;
  const connection = await authorizeChatGpt(directory, overrides);
  if (connection.expiresAt > now() + 30_000) {
    overrides.report?.('ChatGPT sign-in is ready.');
    return connection.accessToken;
  }

  overrides.report?.('Renewing the saved ChatGPT session.');
  const lockPath = join(directory, 'refresh.lock');
  try {
    await writeProtected(lockPath, String(process.pid), false);
  } catch (error) {
    if (hasCode(error, 'EEXIST')) throw new AuthorizationError('ChatGPT session renewal is already locked.');
    throw new AuthorizationError('Could not lock the ChatGPT session for renewal.');
  }

  try {
    const latest = await loadConnection(directory);
    if (!latest) throw new AuthorizationError('The ChatGPT connection is unavailable.');
    if (latest.expiresAt > now() + 30_000) return latest.accessToken;
    if (!latest.refreshToken) throw new AuthorizationError('The ChatGPT session needs a new sign-in.');

    const tokens = await exchangeTokens(overrides.request ?? fetch, {
      grant_type: 'refresh_token',
      client_id: latest.clientId,
      refresh_token: latest.refreshToken,
    });
    await saveConnection(directory, {
      ...latest,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? latest.refreshToken,
      scopes: tokens.scopes,
      expiresAt: now() + tokens.expires_in * 1_000,
    });
    return tokens.access_token;
  } catch (error) {
    if (error instanceof AuthorizationError) throw error;
    throw new AuthorizationError('Could not renew the ChatGPT session.');
  } finally {
    await rm(lockPath, { force: true });
  }
}
