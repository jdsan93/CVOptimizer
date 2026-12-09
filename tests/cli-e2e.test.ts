import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, test, vi } from 'vitest';
import { getChatGptAccessToken } from '../src/chatgpt-auth.ts';
import { runCli } from '../src/command.ts';
import { generateResume } from '../src/generate.ts';
import { createResponsesClient } from '../src/responses.ts';

const profilePath = 'tests/fixtures/career-profile.example.json';

test.each([
  { language: 'en', postingPath: 'tests/fixtures/job-posting.txt', plan: 'selection-plan.example.json',
    sections: ['Profile', 'Areas of Expertise', 'Professional Experience', 'Education'],
    evidence: 'Built responsive portal pages using Tailwind CSS.', role: 'Frontend_Engineer' },
  { language: 'es', postingPath: 'tests/fixtures/job-posting.es.txt', plan: 'selection-plan.es.example.json',
    sections: ['Perfil', 'Áreas de especialización', 'Experiencia profesional', 'Educación'],
    evidence: 'Desarrolló páginas adaptables para un portal con Tailwind CSS.', role: 'Senior_Software_Engineer' },
])('runs the complete CLI in $language with mocked browser and provider boundaries', async ({ language, postingPath, plan, sections, evidence, role }) => {
  const directory = await mkdtemp(join(tmpdir(), 'cvoptimizer-e2e-'));
  const authDirectory = join(directory, 'auth');
  const outputDirectory = join(directory, 'output');
  const terminal = { stdout: vi.fn(), stderr: vi.fn() };
  const redirectUri = 'http://127.0.0.1:43123/auth/callback';
  const result = Promise.withResolvers<URL>();
  const openBrowser = vi.fn(async (url: URL) => {
    result.resolve(new URL(`${redirectUri}?state=${url.searchParams.get('state')}&code=fixture&client_id=oaiapp_e2e`));
  });
  const request = vi.fn<typeof fetch>(async (url) => {
    const { pathname } = new URL(String(url));
    if (pathname.endsWith('/token')) {
      return Response.json({ access_token: 'fixture-access', refresh_token: 'fixture-refresh',
        id_token: 'fixture-identity', token_type: 'Bearer', expires_in: 3600,
        scope: 'resource.invoke chatgpt.tokens.use.direct' });
    }
    if (pathname === '/v1/models') return Response.json({ models: [{ slug: 'gpt-6.2-sol', visibility: 'list' }] });
    if (pathname === '/v1/responses') {
      const selection = await readFile(new URL(`./fixtures/${plan}`, import.meta.url), 'utf8');
      return new Response(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: selection })}\n\ndata: {"type":"response.completed"}\n\n`);
    }
    throw new Error('Unexpected endpoint in fictional run.');
  });
  try {
    const originalProfile = await readFile(profilePath);
    const exit = await runCli(['generate', postingPath, '--profile', profilePath], terminal, (input) => {
      const responses = createResponsesClient(() => getChatGptAccessToken(authDirectory, {
        openBrowser,
        request,
        listen: async () => ({ redirectUri, callback: result.promise, close: () => undefined }),
        verifyIdentity: async () => ({ subject: 'fictional-account' }),
        report: input.report,
      }), request, input.report);
      return generateResume(input, { responses, directory: outputDirectory });
    });
    expect(exit).toBe(0);
    const progress = terminal.stderr.mock.calls.map(([message]) => message);
    expect(progress).toEqual([
      expect.stringMatching(/^\[CVOptimizer \+\d+\.\d+s\] Reading job posting /),
      expect.stringContaining('Reading and validating career profile'),
      expect.stringContaining('Preparing the posting and career evidence'),
      expect.stringContaining('Checking for a saved ChatGPT sign-in'),
      expect.stringContaining('Setting up the local callback'),
      expect.stringContaining('Approve CVOptimizer there to continue'),
      expect.stringContaining('Browser approval received'),
      expect.stringContaining('Verifying the ChatGPT account'),
      expect.stringContaining('Saving the ChatGPT sign-in locally'),
      expect.stringContaining('ChatGPT sign-in is ready'),
      expect.stringContaining('Looking up GPT models'),
      expect.stringContaining('Sending one matching request to gpt-6.2-sol at low reasoning effort'),
      expect.stringContaining('Waiting for the streamed response to finish'),
      expect.stringContaining('Validating the model’s selection'),
      expect.stringContaining(`Assembling the ${language === 'es' ? 'Spanish' : 'English'} résumé`),
      expect.stringContaining('Measuring the résumé layout'),
      expect.stringContaining('Rendering the 1-page PDF'),
      expect.stringContaining('Verified the rendered PDF has 1 page'),
      expect.stringContaining('Saving the finished résumé PDF locally'),
      expect.stringContaining('Résumé PDF saved'),
    ]);
    expect(progress.join('\n')).not.toMatch(/fixture-access|fixture-refresh|fixture-identity|morgan@example\.test|Morgan Example/);
    expect(openBrowser).toHaveBeenCalledOnce();
    expect(request.mock.calls.map(([url]) => new URL(String(url)).pathname))
      .toEqual(['/api/accounts/oauth/token', '/v1/models', '/v1/responses']);
    const [, requestOptions] = request.mock.calls[2];
    const body = JSON.parse(String(requestOptions?.body));
    const payload = JSON.parse(body.input[0].content);
    expect(payload.posting).toBe(await readFile(postingPath, 'utf8'));
    expect(payload.profile).not.toHaveProperty('localContact');
    expect(body.input[0].content).not.toContain('morgan@example.test');
    expect(await readFile(profilePath)).toEqual(originalProfile);

    expect(terminal.stdout).toHaveBeenCalledOnce();
    const [published] = terminal.stdout.mock.calls[0];
    expect(basename(published)).toBe(`Morgan_Example_${role}.pdf`);
    if (language === 'en') expect(dirname(published)).toBe(join(outputDirectory, 'Example_Studio'));
    else expect(basename(dirname(published))).toMatch(/^\d{4}-\d{2}-\d{2}_.*Z$/u);
    const pdf = await getDocument({ data: new Uint8Array(await readFile(published)), useSystemFonts: true }).promise;
    try {
      expect(pdf.numPages).toBe(1);
      const page = await pdf.getPage(1);
      const text = (await page.getTextContent()).items.map((item) => 'str' in item ? item.str : '').join(' ');
      for (const fragment of ['Morgan Example', 'morgan@example.test', ...sections, 'Tailwind CSS', evidence]) {
        expect(text).toContain(fragment);
      }
    } finally {
      await pdf.destroy();
    }
    expect(await readdir(outputDirectory)).toHaveLength(1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
