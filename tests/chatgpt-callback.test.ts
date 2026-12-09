import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { expect, test, vi } from 'vitest';
import { listenForCallback } from '../src/chatgpt-auth.ts';

vi.mock('node:http', () => ({ createServer: vi.fn() }));

test('flushes the browser reply and closes any surviving callback connections', async () => {
  const calls: string[] = [];
  const server = Object.assign(new EventEmitter(), {
    listen: (_port: number, _host: string, ready: () => void) => ready(),
    address: () => ({ port: 44001 }),
    close: () => calls.push('close listener'),
    closeAllConnections: () => calls.push('close connections'),
  });
  vi.mocked(createServer).mockReturnValue(server as unknown as ReturnType<typeof createServer>);
  const listener = await listenForCallback();
  let finishedWriting: (() => void) | undefined;
  const handler = vi.mocked(createServer).mock.calls[0][0] as (request: unknown, response: unknown) => void;
  handler({ method: 'GET', url: '/auth/callback?state=fixture' }, {
    writeHead: () => ({ end: (_message: string, finished: () => void) => { finishedWriting = finished; } }),
  });
  const callback = vi.fn();
  void listener.callback.then(callback);
  try {
    await new Promise((resolve) => setImmediate(resolve));
    expect(callback).not.toHaveBeenCalled();
    expect(finishedWriting).toBeTypeOf('function');
    finishedWriting?.();
    await expect(listener.callback).resolves.toBeInstanceOf(URL);
  } finally {
    listener.close();
  }
  expect(calls).toEqual(['close listener', 'close connections']);
});
