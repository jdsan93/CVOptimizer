import type { CareerProfile } from './profile.ts';
import { MatchingError } from './responses.ts';
import { buildSkillIndex, defaultSkillLabel, findSkillMentions } from './skill-index.ts';

type MatchingProfile = Omit<CareerProfile, 'localContact' | 'localOnly'>;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
}

function literalPattern(value: string) {
  const body = value.split(/\s+/u).map(escapeRegex).join('\\s+');
  return new RegExp('(?<![\\p{L}\\p{N}])' + body + '(?![\\p{L}\\p{N}])', 'giu');
}

function privatePatterns(profile: CareerProfile): RegExp[] {
  const values = new Set([...profile.localOnly, ...Object.values(profile.localContact ?? {}).flat()]);
  const patterns = [...values]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .sort((first, second) => second.length - first.length)
    .map(literalPattern);

  const phoneDigits = profile.localContact?.phone?.replace(/\D/gu, '') ?? '';
  if (phoneDigits.length >= 7) {
    const body = [...phoneDigits].join('[\\s().-]*');
    patterns.push(new RegExp('(?<!\\d)\\+?' + body + '(?!\\d)', 'gu'));
  }
  return patterns;
}

export function prepareMatchingInput(posting: string, profile: CareerProfile) {
  const patterns = privatePatterns(profile);

  function redact(value: unknown, identifier = false): unknown {
    if (typeof value === 'string') {
      let sanitized = value;
      for (const pattern of patterns) sanitized = sanitized.replace(pattern, '');
      if (identifier && sanitized !== value) {
        throw new MatchingError('Private details appear in a career identifier.');
      }
      if (patterns.some((pattern) => sanitized.search(pattern) >= 0)) {
        throw new MatchingError('Private details remain in the career information.');
      }
      return sanitized;
    }
    if (Array.isArray(value)) return value.map((item) => redact(item, identifier));
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [
        key, redact(item, key === 'id' || key.endsWith('Ids')),
      ]));
    }
    return value;
  }

  const careerData = {
    skills: profile.skills,
    roles: profile.roles,
    projects: profile.projects,
    education: profile.education,
    training: profile.training,
    certifications: profile.certifications,
    facts: profile.facts,
    interests: profile.interests,
  } satisfies MatchingProfile;
  const projected = redact(careerData) as MatchingProfile;
  const index = buildSkillIndex(projected);
  const skillHints = findSkillMentions(posting, index).map((skillId) => ({
    skillId,
    evidence: index.bySkill.get(skillId) ?? [],
  }));
  const defaultSkillLabels = projected.skills.map((skill) => ({ skillId: skill.id, label: defaultSkillLabel(skill, posting) }));
  return { posting, profile: projected, skillHints, defaultSkillLabels };
}
