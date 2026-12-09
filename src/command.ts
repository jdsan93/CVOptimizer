import { readFile } from 'node:fs/promises';
import { inspect, parseArgs } from 'node:util';
import { AuthorizationError } from './chatgpt-auth.ts';
import { loadProfile, ProfileError } from './profile.ts';
import type { CareerProfile } from './profile.ts';
import { startProgress } from './progress.ts';
import type { ProgressReporter } from './progress.ts';
import { MatchingError } from './responses.ts';
import { OutputError } from './resume-pdf.ts';

interface Terminal {
  stdout: (message: string) => void;
  stderr: (message: string) => void;
}

export interface GenerationInputs {
  posting: string;
  profile: CareerProfile;
  report?: ProgressReporter;
}

type Generate = (inputs: GenerationInputs) => Promise<string>;
const usage = 'Usage: cvoptimizer generate <posting.txt> [--profile <profile.json>]';

class PostingError extends Error {}

async function readPosting(path: string): Promise<string> {
  let posting: string;
  try {
    posting = await readFile(path, 'utf8');
  } catch {
    throw new PostingError('Posting file is missing or unreadable.');
  }
  if (!posting.trim()) throw new PostingError('Posting file contains no text.');
  return posting;
}

export async function runCli(args: readonly string[], terminal: Terminal, generate?: Generate): Promise<number> {
  let input;
  try {
    input = parseArgs({
      args: [...args],
      options: { profile: { type: 'string', default: '.cvoptimizer/career-profile.json' } },
      allowPositionals: true,
    });
  } catch {
    terminal.stderr(usage);
    return 1;
  }

  const [command, postingPath] = input.positionals;
  if (command !== 'generate' || !postingPath || input.positionals.length !== 2) {
    terminal.stderr(usage);
    return 1;
  }

  const { report, stop } = startProgress(terminal.stderr);
  try {
    report(`Reading job posting ${inspect(postingPath)}.`);
    const posting = await readPosting(postingPath);
    report(`Reading and validating career profile ${inspect(input.values.profile)}.`);
    const profile = await loadProfile(input.values.profile);
    if (!generate) {
      terminal.stderr('Résumé generation is unavailable.');
      return 1;
    }
    const path = await generate({ posting, profile, report });
    report('Résumé PDF saved.');
    terminal.stdout(path);
    return 0;
  } catch (error) {
    if (error instanceof PostingError) terminal.stderr(`Posting input error: ${error.message}`);
    else if (error instanceof ProfileError) terminal.stderr(`Profile input error: ${error.message}`);
    else if (error instanceof AuthorizationError) terminal.stderr(`Authorization error: ${error.message}`);
    else if (error instanceof MatchingError) terminal.stderr(`Matching error: ${error.message}`);
    else if (error instanceof OutputError) terminal.stderr(`Output error: ${error.message}`);
    else terminal.stderr('Résumé generation failed.');
    return 1;
  } finally {
    stop();
  }
}
