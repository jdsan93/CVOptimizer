import { expect, test } from 'vitest';
import { parseProfile } from '../src/profile.ts';
import { buildSkillIndex, findSkillMentions } from '../src/skill-index.ts';

const profile = parseProfile(JSON.stringify({
  skills: [
    { id: 'cpp', name: 'C++', aliases: ['Modern C++', 'Systems'] },
    { id: 'c', name: 'C' },
    { id: 'linux', name: 'Linux', aliases: ['Systems'] },
    { id: 'untagged', name: 'Spreadsheet design' },
  ],
  roles: [
    { id: 'systems-role', title: 'Engineer', organization: 'Example', skillIds: ['cpp'] },
    { id: 'infra-role', title: 'Consultant', organization: 'Example Studio' },
  ],
  projects: [
    { id: 'build-tool', title: 'Build Tool', roleIds: ['systems-role', 'infra-role'], facts: [
      { id: 'tool-delivery', text: 'Delivered a build tool.', skillIds: ['cpp'] },
    ] },
    { id: 'independent-tool', title: 'Independent Tool', skillIds: ['cpp'] },
  ],
  education: [{ id: 'engineering-degree', title: 'Engineering', skillIds: ['cpp'] }],
  training: [{ id: 'systems-course', title: 'Systems course', skillIds: ['cpp'] }],
  certifications: [{ id: 'systems-certification', title: 'Systems certificate', skillIds: ['linux'] }],
}));

test('matches canonical names and ambiguous aliases with punctuation-aware boundaries', () => {
  const index = buildSkillIndex(profile);
  expect(index.byName.get('modern c++')).toEqual(['cpp']);
  expect(index.byName.get('systems')).toEqual(['cpp', 'linux']);
  expect(findSkillMentions('Modern   C++, Systems and LINUX', index).sort()).toEqual(['cpp', 'linux']);
  expect(findSkillMentions('Design ecosystems with enc++apsulation', index)).toEqual([]);
  expect(findSkillMentions('Spreadsheet design and C.', index).sort()).toEqual(['c', 'untagged']);
});

test('indexes every skill and retains project provenance, parent roles and training', () => {
  const index = buildSkillIndex(profile);
  expect(index.bySkill.get('cpp')).toEqual([
    { kind: 'role', id: 'systems-role' },
    { kind: 'project', id: 'build-tool', roleIds: ['systems-role', 'infra-role'] },
    { kind: 'project', id: 'independent-tool', roleIds: [] },
    { kind: 'education', id: 'engineering-degree' },
    { kind: 'training', id: 'systems-course' },
  ]);
  expect(index.bySkill.get('linux')).toEqual([{ kind: 'certification', id: 'systems-certification' }]);
  expect(index.bySkill.get('untagged')).toEqual([]);
});
