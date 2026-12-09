import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadProfile, parseProfile } from '../src/profile.ts';

function example() {
  return readFile(new URL('./fixtures/career-profile.example.json', import.meta.url), 'utf8');
}

test('loads a fictional editable profile and reads fresh edits without rewriting the file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cvoptimizer-profile-'));
  try {
    const path = join(directory, 'profile.json');
    const original = await example();
    await writeFile(path, original);
    const first = await loadProfile(path);
    expect(first.roles[0].title).toBe('Frontend Engineer');
    expect(first.projects[0].roleIds).toEqual([first.roles[0].id]);
    expect(Object.isFrozen(first.roles[0])).toBe(true);

    const edited = original.replace('Frontend Engineer', 'Senior Frontend Engineer');
    await writeFile(path, edited);
    expect((await loadProfile(path)).roles[0].title).toBe('Senior Frontend Engineer');
    expect(first.roles[0].title).toBe('Frontend Engineer');
    expect(await readFile(path, 'utf8')).toBe(edited);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('reports JSON syntax locations without exposing private values', () => {
  expect(() => parseProfile('{"localContact":"personal@example.test",}'))
    .toThrow(/^Invalid profile JSON at (position|line) /);
});

test('identifies invalid field types, duplicate IDs, and wrong-kind references', async () => {
  const raw = JSON.parse(await example());
  raw.roles[0].title = false;
  expect(() => parseProfile(JSON.stringify(raw))).toThrow('roles.0.title');
  raw.roles[0].title = 'Frontend Engineer';
  raw.projects[0].roleIds = [raw.skills[0].id];
  expect(() => parseProfile(JSON.stringify(raw))).toThrow('projects.0.roleIds.0');
  raw.projects[0].roleIds = [];
  raw.skills.push(raw.skills[0]);
  expect(() => parseProfile(JSON.stringify(raw))).toThrow('skills.1.id');
});

test('validates portable date precision and rejects impossible calendar dates', async () => {
  const raw = JSON.parse(await example());
  raw.roles[0].startDate = '2025-02-29';
  expect(() => parseProfile(JSON.stringify(raw))).toThrow('roles.0.startDate');
  raw.roles[0].startDate = '2024-02-29';
  expect(parseProfile(JSON.stringify(raw)).roles[0].startDate).toBe('2024-02-29');
});
