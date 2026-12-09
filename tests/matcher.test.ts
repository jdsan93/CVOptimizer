import { readFile } from 'node:fs/promises';
import { expect, test, vi } from 'vitest';
import { matchResume } from '../src/matcher.ts';
import { parseProfile } from '../src/profile.ts';
import { MatchingError } from '../src/responses.ts';

const posting = 'Build responsive interfaces using Tailwind CSS.';

async function profile() {
  return parseProfile(await readFile(new URL('./fixtures/career-profile.example.json', import.meta.url), 'utf8'));
}

function examplePlan() {
  return {
    postingAssessment: { allSubstantiveTextIsSpanish: false },
    wording: { language: 'en', items: [
      { sourceId: 'tailwind-css', field: 'skillLabel', sourceLabel: 'Tailwind', text: 'Tailwind' },
    ] },
    ratings: [
      { id: 'tailwind-css', relevance: 3, postingEvidence: 'Tailwind CSS', evidenceIds: ['customer-portal-interface'] },
      { id: 'frontend-engineer', relevance: 2, postingEvidence: 'responsive interfaces', evidenceIds: ['frontend-scope'] },
      { id: 'customer-portal', relevance: 3, postingEvidence: 'Tailwind CSS', evidenceIds: ['customer-portal-interface'] },
      { id: 'independent-checklist', relevance: 0 },
      { id: 'information-systems-degree', relevance: 0 },
      { id: 'responsive-design-workshop', relevance: 1, postingEvidence: 'responsive interfaces' },
    ],
    selection: [
      { sourceId: 'tailwind-css', section: 'expertise', relevance: 3, priority: 0, alias: 'Tailwind' },
      { sourceId: 'customer-portal-interface', section: 'experience', relevance: 3, priority: 1, roleId: 'frontend-engineer' },
      { sourceId: 'information-systems-degree', section: 'education', relevance: 0, priority: 2 },
    ],
  };
}

test('sends one complete rubric request and keeps a rating for every record, including omissions', async () => {
  const complete = vi.fn(async () => JSON.stringify(examplePlan()));
  const plan = await matchResume(posting, await profile(), { complete });

  expect(complete).toHaveBeenCalledOnce();
  const [instructions, payload] = (complete.mock.calls as unknown as [[string, string]])[0];
  expect(instructions).toMatch(/3: Strong, direct evidence/);
  expect(instructions).toMatch(/0: No clear relevance/);
  expect(instructions).toContain('Choose a concise source-backed Profile and supported Areas of Expertise entries when suitable evidence exists.');
  expect(JSON.parse(payload)).toMatchObject({ posting, profile: { roles: [{ id: 'frontend-engineer' }] },
    defaultSkillLabels: [{ skillId: 'tailwind-css', label: 'Tailwind CSS' }] });
  expect(payload).not.toContain('morgan@example.test');
  expect(plan.ratings).toContainEqual(expect.objectContaining({ id: 'independent-checklist', relevance: 0 }));
  expect(plan.selection).toHaveLength(3);
  expect(plan.language).toBe('en');
});

const spanish = 'Senior Software Engineer\nDesarrollar interfaces con Tailwind. Se requiere inglés avanzado.';

test.each([
  [spanish, true, undefined, 'es'],
  ['Desarrollar interfaces con Tailwind. Envíe su CV en inglés.', true, 'Envíe su CV en inglés.', 'en'],
  [`${spanish}\nMaintain automated test suites.`, false, undefined, 'en'],
  ['Tailwind', false, undefined, 'en'],
] as const)('uses the language assessment for %j', async (postingText, allSubstantiveTextIsSpanish, englishCvRequest, language) => {
  const plan = examplePlan();
  const result = await matchResume(postingText, await profile(), { complete: async () => JSON.stringify({
    ...plan, ratings: plan.ratings.map(({ postingEvidence: _evidence, ...rating }) => rating),
    postingAssessment: { allSubstantiveTextIsSpanish, englishCvRequest }, wording: { ...plan.wording, language },
  }) });
  expect(result.language).toBe(language);
});

test.each([
  { postingAssessment: { allSubstantiveTextIsSpanish: false, englishCvRequest: 'CV in English' } },
  { wording: { language: 'es', items: [] } },
  { wording: { language: 'en', items: Array(2).fill(examplePlan().wording.items[0]) } },
  { wording: { language: 'en', items: [{ sourceId: 'frontend-scope', field: 'title', text: 'Title' }] } },
  { wording: { language: 'en', items: [{ sourceId: 'missing', field: 'fact', text: 'Unknown fact' }] } },
  { wording: { language: 'en', items: [{ sourceId: 'tailwind-css', field: 'skillLabel', sourceLabel: 'Expert', text: 'Expert' }] } },
  { wording: { language: 'en', items: [{ sourceId: 'tailwind-css', field: 'skillLabel', sourceLabel: 'Tailwind CSS', text: 'Tailwind CSS' }] } },
])('rejects invalid language assessment or wording %j', async (overrides) => {
  await expect(matchResume(posting, await profile(), {
    complete: async () => JSON.stringify({ ...examplePlan(), ...overrides }),
  })).rejects.toBeInstanceOf(MatchingError);
});

test.each(['missing', 'duplicate', 'invalid level', 'unsupported evidence'])(
  'rejects %s ratings before assembly', async (problem) => {
    const plan = examplePlan();
    if (problem === 'missing') plan.ratings.pop();
    if (problem === 'duplicate') plan.ratings.push(plan.ratings[0]);
    if (problem === 'invalid level') plan.ratings[0].relevance = 4;
    if (problem === 'unsupported evidence') plan.ratings[0].evidenceIds = ['responsive-training-fabricated'];
    const complete = vi.fn(async () => JSON.stringify(plan));
    await expect(matchResume(posting, await profile(), { complete })).rejects.toBeInstanceOf(MatchingError);
    expect(complete).toHaveBeenCalledOnce();
  },
);

test('rejects invented facts or aliases and malformed output', async () => {
  for (const invalid of [
    '{',
    JSON.stringify({ ...examplePlan(), selection: [{ sourceId: 'imaginary-fact', section: 'experience', relevance: 3, priority: 0 }] }),
    JSON.stringify({ ...examplePlan(), selection: [{ sourceId: 'tailwind-css', section: 'expertise', relevance: 3, priority: 0, alias: 'Tailwind expert' }] }),
  ]) {
    await expect(matchResume(posting, await profile(), { complete: async () => invalid })).rejects.toBeInstanceOf(MatchingError);
  }
});

test('drops unknown skill suggestions while keeping usable evidence', async () => {
  const plan = examplePlan();
  plan.selection.push({ sourceId: 'missing-skill', section: 'expertise', relevance: 3, priority: 0 });
  const result = await matchResume(posting, await profile(), { complete: async () => JSON.stringify(plan) });
  expect(result.selection).toHaveLength(3);
});
