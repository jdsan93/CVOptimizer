import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { runCli } from '../src/command.ts';

const postingPath = fileURLToPath(new URL('./fixtures/job-posting.txt', import.meta.url));
const profilePath = fileURLToPath(new URL('./fixtures/career-profile.example.json', import.meta.url));

function terminal() {
  return { stdout: vi.fn<(message: string) => void>(), stderr: vi.fn<(message: string) => void>() };
}

test('reports a controlled diagnostic when résumé generation is unavailable', async () => {
  const output = terminal();
  const exitCode = await runCli(['generate', postingPath, '--profile', profilePath], output);

  expect(exitCode).toBe(1);
  expect(output.stdout).not.toHaveBeenCalled();
  expect(output.stderr).toHaveBeenLastCalledWith('Résumé generation is unavailable.');
});

test('passes the verbatim posting and validated profile to generation', async () => {
  const generate = vi.fn(async () => '/tmp/example.pdf');
  const output = terminal();

  const result = await runCli(['generate', postingPath, '--profile', profilePath], output, generate);

  expect(result).toBe(0);
  expect(generate).toHaveBeenCalledExactlyOnceWith({
    posting: await readFile(postingPath, 'utf8'),
    profile: expect.objectContaining({ roles: [expect.objectContaining({ id: 'frontend-engineer' })] }),
    report: expect.any(Function),
  });
});

test('reports an ongoing wait and stops reminders after generation fails', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    const started = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<string>();
    const output = terminal();
    const run = runCli(['generate', postingPath, '--profile', profilePath], output, async ({ report }) => {
      report?.('Waiting for browser approval.');
      started.resolve();
      return finished.promise;
    });

    await started.promise;
    expect(output.stderr).toHaveBeenLastCalledWith(expect.stringMatching(/\] Waiting for browser approval\.$/));
    vi.advanceTimersByTime(15_000);
    expect(output.stderr).toHaveBeenLastCalledWith(expect.stringMatching(/Still in progress\. Waiting for browser approval\.$/));
    expect(output.stdout).not.toHaveBeenCalled();

    finished.reject(new Error('fixture failure'));
    expect(await run).toBe(1);
    vi.advanceTimersByTime(30_000);
    expect(output.stderr).toHaveBeenLastCalledWith('Résumé generation failed.');
    expect(output.stdout).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

test('stops before generation for missing, unreadable, empty, or blank postings', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cvoptimizer-posting-'));
  try {
    const empty = join(directory, 'empty.txt');
    const whitespace = join(directory, 'whitespace.txt');
    await writeFile(empty, '');
    await writeFile(whitespace, '  \n\t');
    const generate = vi.fn();
    for (const path of [join(directory, 'missing.txt'), directory, empty, whitespace]) {
      const output = terminal();
      expect(await runCli(['generate', path, '--profile', profilePath], output, generate)).toBe(1);
      expect(output.stderr).toHaveBeenCalledWith(expect.stringMatching(/^Posting input error:/));
      expect(output.stdout).not.toHaveBeenCalled();
    }
    expect(generate).not.toHaveBeenCalled();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('reports a missing or invalid profile before starting generation', async () => {
  const generate = vi.fn();
  const output = terminal();
  const result = await runCli(['generate', postingPath, '--profile', postingPath], output, generate);
  expect(result).toBe(1);
  expect(output.stderr).toHaveBeenCalledWith(expect.stringMatching(/^Profile input error: Invalid profile JSON/));
  expect(generate).not.toHaveBeenCalled();
});
