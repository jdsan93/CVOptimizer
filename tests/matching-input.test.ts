import { expect, test } from 'vitest';
import { parseProfile } from '../src/profile.ts';
import { prepareMatchingInput } from '../src/matching-input.ts';

test('includes the verbatim posting and all career records while scrubbing known personal details', () => {
  const profile = parseProfile(JSON.stringify({
    localContact: { name: 'Alex Example', email: 'alex@example.test', phone: '+1 (555) 123-4567',
      address: '15 Private Road', links: ['https://personal.example.test'] },
    localOnly: ['Private Handle'],
    skills: [{ id: 'tailwind-css', name: 'Tailwind CSS', aliases: ['Tailwind'] }],
    roles: [{ id: 'frontend', title: 'Frontend', organization: 'Acme', skillIds: ['tailwind-css'], facts: [
      { id: 'frontend-fact', text: 'ALEX   EXAMPLE used Tailwind. Contact +1-555-123-4567 or ALEX@EXAMPLE.TEST.' },
    ] }],
    projects: [{ id: 'project', title: 'Project', roleIds: ['frontend'] }],
    education: [{ id: 'degree', title: 'Degree' }],
    training: [{ id: 'course', title: 'Course' }],
    certifications: [{ id: 'certificate', title: 'Certificate' }],
    facts: [{ id: 'background', text: 'Private Handle gave a talk at 15 Private Road.' }],
    interests: [{ id: 'interests', text: 'Published at https://personal.example.test.' }],
  }));
  const posting = '\nWe ship with Tailwind.\r\n';
  const payload = prepareMatchingInput(posting, profile);
  const serialized = JSON.stringify(payload).toLowerCase();

  expect(payload.posting).toBe(posting);
  for (const key of ['skills', 'roles', 'projects', 'education', 'training', 'certifications', 'facts', 'interests']) {
    expect(payload.profile).toHaveProperty(key);
  }
  for (const privateValue of ['alex@example.test', 'example used', '555-123-4567', 'private road', 'private handle', 'personal.example.test']) {
    expect(serialized).not.toContain(privateValue);
  }
  expect(payload.profile).not.toHaveProperty('localContact');
  expect(payload.profile).not.toHaveProperty('localOnly');
  expect(payload.skillHints).toEqual([{ skillId: 'tailwind-css', evidence: [{ kind: 'role', id: 'frontend' }] }]);
  expect(profile.roles[0].facts[0].text).toContain('ALEX@EXAMPLE.TEST');
});

test('fails safely if a private value is part of a stable ID instead of corrupting references', () => {
  const profile = parseProfile(JSON.stringify({
    localOnly: ['private-name'],
    skills: [{ id: 'private-name', name: 'A skill' }], roles: [], education: [],
  }));
  expect(() => prepareMatchingInput('Posting', profile)).toThrow('Private details appear in a career identifier.');
});
