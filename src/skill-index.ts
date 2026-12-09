import type { CareerProfile } from './profile.ts';

export type EvidenceReference =
  | { kind: 'role' | 'education' | 'training' | 'certification'; id: string }
  | { kind: 'project'; id: string; roleIds: readonly string[] };

export interface SkillIndex {
  byName: ReadonlyMap<string, readonly string[]>;
  bySkill: ReadonlyMap<string, readonly EvidenceReference[]>;
}

export function normalizeSkillName(value: string): string {
  return value.trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function buildSkillIndex(profile: Pick<CareerProfile, 'skills' | 'roles' | 'projects' | 'education' | 'training' | 'certifications'>): SkillIndex {
  const byName = new Map<string, string[]>();
  const bySkill = new Map<string, EvidenceReference[]>();

  for (const skill of profile.skills) {
    bySkill.set(skill.id, []);
    const names = new Set([skill.name, ...skill.aliases].map(normalizeSkillName));
    for (const name of names) {
      if (!name) continue;
      const matches = byName.get(name) ?? [];
      matches.push(skill.id);
      byName.set(name, matches);
    }
  }

  const collections = [
    ['roles', 'role'],
    ['projects', 'project'],
    ['education', 'education'],
    ['training', 'training'],
    ['certifications', 'certification'],
  ] as const;

  for (const [collection, kind] of collections) {
    for (const record of profile[collection]) {
      const reference: EvidenceReference = 'roleIds' in record
        ? { kind: 'project', id: record.id, roleIds: record.roleIds }
        : { kind: kind as Exclude<EvidenceReference['kind'], 'project'>, id: record.id };
      const used = new Set([...record.skillIds, ...record.facts.flatMap((fact) => fact.skillIds)]);
      for (const skillId of used) bySkill.get(skillId)?.push(reference);
    }
  }
  return { byName, bySkill };
}

export function findSkillMentions(posting: string, index: SkillIndex): string[] {
  const source = normalizeSkillName(posting);
  const mentions = new Set<string>();
  for (const [name, skillIds] of index.byName) {
    if (skillNamePattern(name).test(source)) {
      for (const skillId of skillIds) mentions.add(skillId);
    }
  }
  return [...mentions];
}

export function mentionsSkillName(posting: string, name: string): boolean {
  const normalized = normalizeSkillName(name);
  return normalized.length > 0 && skillNamePattern(normalized).test(normalizeSkillName(posting));
}

export function defaultSkillLabel(skill: CareerProfile['skills'][number], posting: string): string {
  return [skill.name, ...skill.aliases].map((name) => name.trim()).sort((first, second) => second.length - first.length)
    .find((name) => mentionsSkillName(posting, name)) ?? skill.name.trim();
}

function skillNamePattern(normalizedName: string): RegExp {
  const literal = normalizedName.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?<![\\p{L}\\p{N}_+#])' + literal + '(?![\\p{L}\\p{N}_+#])', 'u');
}
