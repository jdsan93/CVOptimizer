import { link, lstat, mkdir, mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { getChatGptAccessToken } from './chatgpt-auth.ts';
import type { GenerationInputs } from './command.ts';
import { matchResume } from './matcher.ts';
import { readPostingNames } from './posting-names.ts';
import { createResponsesClient } from './responses.ts';
import type { ResponsesClient } from './responses.ts';
import { assembleResume, expandResume } from './resume-content.ts';
import { OutputError, renderResumePdf } from './resume-pdf.ts';

interface PublicationOptions {
  name?: string;
  jobTitle?: string;
  company?: string;
  writeFile?: typeof writeFile;
  link?: typeof link;
}

function pathLabel(value: string | undefined): string {
  const words = value?.normalize('NFC').replace(/[^\p{L}\p{N}\p{M}]+/gu, '_').replace(/^_+|_+$/gu, '') ?? '';
  let label = '';
  for (const character of words) {
    if (Buffer.byteLength(label + character) > 96) break;
    label += character;
  }
  return label.replace(/_+$/u, '');
}

function alreadyExists(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}

export async function publishPdf(
  pdf: Buffer,
  directory: string,
  options: PublicationOptions = {},
): Promise<string> {
  const root = resolve(directory);
  const company = pathLabel(options.company);
  const timestamp = new Date().toISOString().replace('T', '_').replaceAll(':', '-').replace('.', '-');
  const reserved = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/iu;
  const folder = join(root, company && !reserved.test(company) ? company : timestamp);
  const name = pathLabel(options.name);
  const role = pathLabel(options.jobTitle).replace(/(^|_)\p{Ll}/gu, (letter) => letter.toUpperCase());
  const filename = [name, role || 'Resume'].filter(Boolean).join('_');
  let staging: string | undefined;
  let createdFolder = false;
  let published = false;
  try {
    await mkdir(root, { recursive: true, mode: 0o700 });
    staging = await mkdtemp(join(root, '.resume-'));
    const temporary = join(staging, 'resume.pdf');
    await (options.writeFile ?? writeFile)(temporary, pdf, { flag: 'wx', mode: 0o600, flush: true });
    try {
      await mkdir(folder, { mode: 0o700 });
      createdFolder = true;
    } catch (error) {
      if (!alreadyExists(error) || !(await lstat(folder)).isDirectory()) throw error;
    }
    for (let version = 1; ; version += 1) {
      const suffix = version === 1 ? '' : `_${version}`;
      const finalPath = join(folder, `${filename}${suffix}.pdf`);
      try {
        // Publish the complete file atomically without replacing a previous application.
        await (options.link ?? link)(temporary, finalPath);
        published = true;
        return finalPath;
      } catch (error) {
        if (!alreadyExists(error)) throw error;
      }
    }
  } catch {
    throw new OutputError('Could not save the finished résumé PDF.');
  } finally {
    if (staging) await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    if (createdFolder && !published) await rmdir(folder).catch(() => undefined);
  }
}

interface GenerationOptions {
  responses?: ResponsesClient;
  render?: typeof renderResumePdf;
  publish?: typeof publishPdf;
  directory?: string;
}

export async function generateResume({ posting, profile, report }: GenerationInputs, options: GenerationOptions = {}) {
  const responses = options.responses ?? createResponsesClient(
    () => getChatGptAccessToken('.cvoptimizer/auth', { report }), fetch, report,
  );
  const plan = await matchResume(posting, profile, responses, report);
  const language = plan.language === 'es' ? 'Spanish' : 'English';
  report?.(`Assembling the ${language} résumé from ${plan.selection.length} validated selections.`);
  const content = assembleResume(profile, plan, posting);
  const pdf = await (options.render ?? renderResumePdf)(content, profile.localContact, report, expandResume(profile, plan, posting));
  report?.('Saving the finished résumé PDF locally.');
  return await (options.publish ?? publishPdf)(pdf, options.directory ?? '.cvoptimizer/output', {
    name: profile.localContact?.name, ...readPostingNames(posting),
  });
}
