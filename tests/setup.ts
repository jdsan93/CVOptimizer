import { afterEach, expect, vi } from 'vitest';

const unmockedFetch = vi.fn<typeof fetch>(async () => {
  throw new Error('Local tests must use mocked HTTP responses.');
});

vi.stubGlobal('fetch', unmockedFetch);

afterEach(() => {
  const requestCount = unmockedFetch.mock.calls.length;
  unmockedFetch.mockClear();
  expect(requestCount, 'Unexpected fetch in a local test. Inject a mock for external requests.').toBe(0);
});
