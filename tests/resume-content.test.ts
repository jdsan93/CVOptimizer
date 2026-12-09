import { expect, test } from 'vitest';
import { parseProfile } from '../src/profile.ts';
import { assembleResume, resumeSections } from '../src/resume-content.ts';
import { wordingKey } from '../src/matcher.ts';
import type { MatchPlan, SelectionPlan } from '../src/matcher.ts';
import { fictionalProfile, pick } from './support/resume.ts';

test('assembles the four headings and traces every claim to reviewed source text', async () => {
  const plan: SelectionPlan = { ratings: [], selection: [
    pick('profile', 'frontend-scope'),
    pick('expertise', 'tailwind-css', { alias: 'Tailwind' }),
    pick('experience', 'customer-portal-interface', { short: true }),
    pick('experience', 'review-checklist', { priority: 1 }),
    pick('education', 'information-systems-degree'),
  ] };
  const content = assembleResume(await fictionalProfile(), plan);

  expect(Object.values(resumeSections)).toEqual(['Profile', 'Areas of Expertise', 'Professional Experience', 'Education']);
  expect(content.profile[0]).toMatchObject({ text: 'Built and maintained customer-facing interfaces.', sourceIds: ['frontend-scope'] });
  expect(content.expertise[0]).toMatchObject({ text: 'Tailwind', sourceIds: ['tailwind-css', 'customer-portal'] });
  expect(content.experience[0]).toMatchObject({
    sourceId: 'frontend-engineer', heading: 'Frontend Engineer', affiliation: 'Example Studio',
    details: [expect.objectContaining({ text: 'Built responsive Tailwind CSS pages.', sourceIds: ['customer-portal-interface'] })],
  });
  expect(content.experience[1]).toMatchObject({ sourceId: 'independent-checklist', heading: 'Design review checklist' });
  expect(content.education[0]).toMatchObject({ sourceId: 'information-systems-degree', heading: 'Bachelor of Information Systems' });
});

test('orders supported facts by relevance and relative priority before chronology', async () => {
  const content = assembleResume(await fictionalProfile(), { ratings: [], selection: [
    pick('profile', 'frontend-scope', { relevance: 1 }),
    pick('profile', 'review-checklist', { relevance: 2 }),
  ] });
  expect(content.profile.map((detail) => detail.sourceIds[0])).toEqual(['review-checklist', 'frontend-scope']);
});

test('qualifies AI-assisted delivery, prioritizes rated skills, and uses an approved posting alias', () => {
  const profile = parseProfile(JSON.stringify({
    skills: [
      { id: 'elixir', name: 'Elixir' },
      { id: 'tailwind-css', name: 'Tailwind CSS', aliases: ['Tailwind'] },
      { id: 'merely-requested', name: 'Unsupported skill' },
      { id: 'training-only', name: 'Language training' },
    ],
    roles: [{ id: 'frontend', title: 'Frontend', organization: 'Example', skillIds: ['tailwind-css'] }],
    projects: [{ id: 'ai-project', title: 'AI project', skillIds: ['elixir'], facts: [
      { id: 'shipped-elixir', text: 'Shipped an Elixir product with AI assistance.', kind: 'delivery' },
    ] }],
    education: [{ id: 'course', title: 'Training', skillIds: ['training-only'] }],
  }));
  const plan: SelectionPlan = {
    ratings: [
      { id: 'elixir', relevance: 3, evidenceIds: ['shipped-elixir'] },
      { id: 'tailwind-css', relevance: 1, evidenceIds: ['frontend'] },
    ],
    selection: [
      pick('expertise', 'tailwind-css', { relevance: 3 }),
      pick('expertise', 'merely-requested', { relevance: 3 }),
      pick('expertise', 'training-only', { relevance: 3 }),
      pick('expertise', 'elixir', { relevance: 1 }),
    ],
  };
  expect(assembleResume(profile, plan, 'We use Elixir and Tailwind.').expertise.map(({ text }) => text))
    .toEqual(['Elixir', 'Tailwind']);
});

test('uses posting priorities for projects and removes redundant technology-only mentions', () => {
  const profile = parseProfile(JSON.stringify({
    skills: [{ id: 'ruby', name: 'Ruby' }],
    roles: [
      { id: 'first-role', title: 'Engineer', organization: 'Example', facts: [
        { id: 'first-ruby', text: 'Technologies: Ruby', skillIds: ['ruby'] },
      ] },
      { id: 'second-role', title: 'Engineer', organization: 'Example 2', facts: [
        { id: 'second-ruby', text: 'Ruby.', skillIds: ['ruby'] },
        { id: 'ruby-achievement', text: 'Trained colleagues to deploy a Ruby application.', skillIds: ['ruby'] },
      ] },
    ],
    projects: [
      { id: 'billing', title: 'Billing', roleIds: ['first-role'], facts: [{ id: 'billing-fact', text: 'Built a billing service.' }] },
      { id: 'portal', title: 'Portal', roleIds: ['first-role'], facts: [{ id: 'portal-fact', text: 'Built a customer portal.' }] },
    ],
    education: [],
  }));

  const experience = (portalRelevance: 1 | 3, billingRelevance: 1 | 3) => assembleResume(profile, { ratings: [], selection: [
    pick('experience', 'portal-fact', { relevance: portalRelevance }),
    pick('experience', 'billing-fact', { relevance: billingRelevance }),
    pick('experience', 'first-ruby', { relevance: 1 }),
    pick('experience', 'second-ruby', { relevance: 1, priority: 1 }),
    pick('experience', 'ruby-achievement', { relevance: 0 }),
  ] }).experience;

  expect(experience(3, 1)[0].details[0].sourceIds).toEqual(['portal-fact']);
  expect(experience(1, 3)[0].details[0].sourceIds).toEqual(['billing-fact']);
  expect(experience(3, 1)[1].details.map((detail) => detail.text)).toEqual(['Trained colleagues to deploy a Ruby application.']);
});

test('keeps AI-assisted delivery and verification together in the full and short forms', () => {
  const profile = parseProfile(JSON.stringify({
    skills: [], roles: [], education: [],
    projects: [{ id: 'ai-project', title: 'Release tracker', facts: [
      { id: 'ai-use', text: 'Used AI to implement the tracker from a specification.', kind: 'ai-assisted-work' },
      { id: 'ai-delivery', text: 'Delivered a release tracker from acceptance criteria.', kind: 'delivery', shortText: 'Delivered a release tracker.' },
      { id: 'ai-verification', text: 'Verified release transitions and failure paths with automated tests.', kind: 'verification', shortText: 'Verified release transitions with tests.' },
    ] }],
  }));
  const resume = assembleResume(profile, { ratings: [], selection: [pick('experience', 'ai-delivery')] });
  expect(resume.experience[0].details).toEqual([expect.objectContaining({
    sourceIds: ['ai-delivery', 'ai-verification'],
    text: 'Delivered a release tracker from acceptance criteria. Verified release transitions and failure paths with automated tests.',
    shortText: 'Delivered a release tracker. Verified release transitions with tests.',
  })]);
});

test('distinguishes work done with AI, an AI feature, and a course in progress', () => {
  const profile = parseProfile(JSON.stringify({
    skills: [], roles: [], education: [],
    projects: [{ id: 'chatbot', title: 'Chatbot project', facts: [
      { id: 'llm-feature', text: 'Implemented an LLM chatbot.', kind: 'ai-feature' },
    ] }],
    facts: [{ id: 'day-to-day', text: 'Used AI to speed up routine development.', kind: 'ai-assisted-work' }],
    training: [{ id: 'agent-course', title: 'Agent development', status: 'in-progress', facts: [
      { id: 'agent-study', text: 'Studying specification-driven development.', kind: 'training' },
    ] }],
  }));
  const resume = assembleResume(profile, { ratings: [], selection: [
    pick('profile', 'day-to-day'), pick('experience', 'llm-feature'), pick('education', 'agent-study'),
  ] });
  expect(resume.profile[0].text).toBe('Used AI to speed up routine development.');
  expect(resume.experience[0].details[0].text).toBe('Implemented an LLM chatbot.');
  expect(resume.education[0]).toMatchObject({ heading: 'Agent development', status: 'in-progress' });
  expect(resume.education[0].details[0].text).toBe('Studying specification-driven development.');
});

test('assembles Spanish text and paired variants from their exact source fields', () => {
  const profile = parseProfile(JSON.stringify({
    skills: [{ id: 'release-management', name: 'Release management', aliases: ['Release planning'] }],
    roles: [{ id: 'engineer', title: 'Software Engineer', organization: 'Example Studio', skillIds: ['release-management'] }],
    projects: [{ id: 'tracker', title: 'Release tracker', roleIds: ['engineer'], facts: [
      { id: 'ai-use', text: 'Used AI to implement the tracker.', kind: 'ai-assisted-work' },
      { id: 'delivery', text: 'Delivered a release tracker for 3 teams.', shortText: 'Delivered a tracker for 3 teams.', kind: 'delivery' },
      { id: 'verification', text: 'Verified release transitions with tests.', kind: 'verification' },
    ] }],
    education: [], training: [{ id: 'course', title: 'System design', status: 'in-progress' }],
  }));
  const wording = new Map([
    [wordingKey('release-management', 'skillLabel', 'Release planning'), 'Planificación de versiones'],
    [wordingKey('engineer', 'title'), 'Ingeniero de software'],
    [wordingKey('tracker', 'title'), 'Registro de versiones'],
    [wordingKey('delivery', 'fact'), 'Entregó un registro de versiones para 3 equipos.'],
    [wordingKey('delivery', 'shortFact'), 'Entregó un registro para 3 equipos.'],
    [wordingKey('verification', 'fact'), 'Verificó las transiciones entre versiones con pruebas.'],
    [wordingKey('course', 'title'), 'Diseño de sistemas'],
  ]);
  const plan: MatchPlan = { ratings: [], selection: [
    pick('profile', 'delivery'), pick('expertise', 'release-management', { alias: 'Release planning' }),
    pick('experience', 'tracker'), pick('experience', 'delivery'), pick('education', 'course'),
  ], language: 'es', wording, defaultSkillLabels: new Map() };
  const resume = assembleResume(profile, plan);

  expect(resume.language).toBe('es');
  expect(resume.profile[0]).toMatchObject({ text: 'Entregó un registro de versiones para 3 equipos.', sourceIds: ['delivery'] });
  expect(resume.expertise[0].text).toBe('Planificación de versiones');
  expect(resume.experience[0]).toMatchObject({ heading: 'Ingeniero de software', affiliation: 'Example Studio', details: [
    expect.objectContaining({ sourceIds: ['tracker'], text: 'Registro de versiones' }),
    expect.objectContaining({ sourceIds: ['delivery', 'verification'],
      text: 'Entregó un registro de versiones para 3 equipos. Verificó las transiciones entre versiones con pruebas.',
      shortText: 'Entregó un registro para 3 equipos. Verificó las transiciones entre versiones con pruebas.' }),
  ] });
  expect(resume.education[0]).toMatchObject({ heading: 'Diseño de sistemas', status: 'in-progress' });

  wording.delete(wordingKey('verification', 'fact'));
  expect(() => assembleResume(profile, plan)).toThrow('The model omitted wording for a selected résumé field.');
});
