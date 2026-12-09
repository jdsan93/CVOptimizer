import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { runCli } from '../src/command.ts';
import { generateResume, publishPdf } from '../src/generate.ts';
import { readPostingNames } from '../src/posting-names.ts';
import { OutputError } from '../src/resume-pdf.ts';

async function temporary<T>(check: (path: string) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), 'cvoptimizer-output-'));
  try {
    return await check(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('publishes the full finalized bytes at a distinct path for each run', async () => {
  await temporary(async (directory) => {
    const labels = { name: 'Morgan Example', jobTitle: 'full-stack Rails engineer', company: '../Example / Studio' };
    const [first, second] = await Promise.all([
      publishPdf(Buffer.from('%PDF-1.0\nfixture'), directory, labels),
      publishPdf(Buffer.from('%PDF-1.0\nsecond fixture'), directory, labels),
    ]);
    expect([first, second].sort()).toEqual([
      join(directory, 'Example_Studio', 'Morgan_Example_Full_Stack_Rails_Engineer.pdf'),
      join(directory, 'Example_Studio', 'Morgan_Example_Full_Stack_Rails_Engineer_2.pdf'),
    ]);
    expect(await readFile(first, 'utf8')).toBe('%PDF-1.0\nfixture');
    expect(await readFile(second, 'utf8')).toBe('%PDF-1.0\nsecond fixture');
    expect(await readdir(directory)).toEqual(['Example_Studio']);
  });
});

test('uses a timestamp when the publisher cannot be identified', async () => {
  await temporary(async (directory) => {
    const result = await publishPdf(Buffer.from('%PDF-1.0\nfixture'), directory, { name: 'Morgan Example' });
    expect(basename(dirname(result))).toMatch(/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}Z$/u);
    expect(basename(result)).toBe('Morgan_Example_Resume.pdf');
  });
});

test('identifies the publisher rather than its client and reads an unlabeled hiring paragraph', () => {
  expect(readPostingNames('Company: Client Studio\nPosted by: Example Recruiting\nJob title: Frontend Engineer'))
    .toEqual({ company: 'Example Recruiting', jobTitle: 'Frontend Engineer' });
  expect(readPostingNames('Example Studio builds business software.\nWe’re looking for a full-stack Rails engineer who enjoys testing.\nWhy Work at Example Studio:'))
    .toEqual({ company: 'Example Studio', jobTitle: 'full-stack Rails engineer' });
});

test.each(['writeFile', 'link'] as const)('removes unpublished output after %s fails', async (method) => {
  await temporary(async (directory) => {
    const fail = vi.fn(async (): Promise<never> => { throw new Error('fictional disk error'); });
    await expect(publishPdf(Buffer.from('proposed content'), directory, { [method]: fail }))
      .rejects.toBeInstanceOf(OutputError);
    expect(fail).toHaveBeenCalledOnce();
    expect(await readdir(directory)).toEqual([]);
  });
});

test('reports a localized layout that still exceeds two pages without publishing it', async () => {
  await temporary(async (directory) => {
    const profile = join(directory, 'profile.json');
    const posting = 'tests/fixtures/job-posting.es.txt';
    await writeFile(profile, JSON.stringify({ skills: [], roles: [], education: [], facts: [
      { id: 'summary', text: 'Built and maintained customer-facing interfaces. '.repeat(1800) },
    ] }));
    const fixturePlan = JSON.stringify({ ratings: [], selection: [{ sourceId: 'summary', section: 'profile', relevance: 3, priority: 0 }],
      postingAssessment: { allSubstantiveTextIsSpanish: true }, wording: { language: 'es', items: [
        { sourceId: 'summary', field: 'fact', text: 'Desarrolló y mantuvo interfaces para clientes. '.repeat(1800) },
      ] } });
    const complete = vi.fn(async () => fixturePlan);
    const publish = vi.fn();
    const output = { stdout: vi.fn(), stderr: vi.fn() };
    const exit = await runCli(['generate', posting, '--profile', profile], output, (input) =>
      generateResume(input, { responses: { complete }, publish }));
    expect(exit).toBe(1);
    expect(output.stderr).toHaveBeenCalledWith(expect.stringContaining('Checking a two-page layout.'));
    expect(output.stderr).toHaveBeenLastCalledWith('Output error: The résumé cannot fit in a readable one- or two-page layout.');
    expect(output.stdout).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledOnce();
  });
});

test('prints a finished path on success and an output diagnostic on failure', async () => {
  const args = ['generate', 'tests/fixtures/job-posting.txt', '--profile', 'tests/fixtures/career-profile.example.json'];
  const output = { stdout: vi.fn(), stderr: vi.fn() };
  expect(await runCli(args, output, async () => '/tmp/finished-resume.pdf')).toBe(0);
  expect(output.stdout).toHaveBeenCalledExactlyOnceWith('/tmp/finished-resume.pdf');
  expect(output.stderr).toHaveBeenLastCalledWith(expect.stringContaining('Résumé PDF saved.'));
  output.stdout.mockClear();
  expect(await runCli(args, output, async () => { throw new OutputError('Could not save the PDF.'); })).toBe(1);
  expect(output.stdout).not.toHaveBeenCalled();
  expect(output.stderr).toHaveBeenLastCalledWith('Output error: Could not save the PDF.');
});
