import { readFile } from 'node:fs/promises';
import type { Selection } from '../../src/matcher.ts';
import { parseProfile } from '../../src/profile.ts';

export function pick(section: Selection['section'], sourceId: string, options: Partial<Selection> = {}): Selection {
  return { section, sourceId, relevance: 2, priority: 0, optional: false, short: false, ...options };
}

export async function fictionalProfile() {
  return parseProfile(await readFile(new URL('../fixtures/career-profile.example.json', import.meta.url), 'utf8'));
}
