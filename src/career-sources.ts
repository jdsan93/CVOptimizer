import type { CareerProfile } from './profile.ts';

export const aiCourseId = 'agents-and-spec-driven-course';

export type CareerFact = CareerProfile['facts'][number];
export type CareerRecord =
  | { kind: 'skill'; entry: CareerProfile['skills'][number] }
  | { kind: 'role'; entry: CareerProfile['roles'][number] }
  | { kind: 'project'; entry: CareerProfile['projects'][number] }
  | { kind: 'education' | 'training' | 'certification'; entry: CareerProfile['education'][number] };

export interface FactSource {
  fact: CareerFact;
  owner?: CareerRecord;
}

export function indexCareerSources(profile: Omit<CareerProfile, 'localContact' | 'localOnly'>) {
  const records: CareerRecord[] = [
    ...profile.skills.map((entry) => ({ kind: 'skill' as const, entry })),
    ...profile.roles.map((entry) => ({ kind: 'role' as const, entry })),
    ...profile.projects.map((entry) => ({ kind: 'project' as const, entry })),
    ...profile.education.map((entry) => ({ kind: 'education' as const, entry })),
    ...profile.training.map((entry) => ({ kind: 'training' as const, entry })),
    ...profile.certifications.map((entry) => ({ kind: 'certification' as const, entry })),
  ];
  const byId = new Map(records.map((record) => [record.entry.id, record]));
  const facts = new Map<string, FactSource>();
  for (const record of records) {
    for (const fact of record.entry.facts) facts.set(fact.id, { fact, owner: record });
  }
  for (const fact of [...profile.facts, ...profile.interests]) facts.set(fact.id, { fact });
  return { byId, facts };
}
