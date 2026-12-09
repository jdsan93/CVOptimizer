import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const text = z.string().trim().min(1);
const id = text.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a lowercase ID such as tailwind-css');
const ids = z.array(id).default([]);

const date = z.string().refine((value) => {
  if (!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) return false;
  const fullDate = [value, ...Array((10 - value.length) / 3).fill('01')].join('-');
  const parsed = new Date(`${fullDate}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(fullDate);
}, 'Expected a valid YYYY, YYYY-MM, or YYYY-MM-DD date');

const dates = {
  startDate: date.optional(),
  endDate: date.optional(),
  ongoing: z.boolean().optional(),
};

const fact = z.strictObject({
  id,
  text,
  shortText: text.optional(),
  skillIds: ids,
  kind: z.enum(['general', 'ai-assisted-work', 'delivery', 'ai-feature', 'verification', 'training'])
    .default('general'),
});
const facts = z.array(fact).default([]);

const skill = z.strictObject({
  id,
  name: text,
  aliases: z.array(text).default([]),
  strength: text.optional(),
  facts,
});

const role = z.strictObject({
  id,
  title: text,
  organization: text,
  ...dates,
  skillIds: ids,
  facts,
});

const project = z.strictObject({
  id,
  title: text,
  organization: text.optional(),
  ...dates,
  roleIds: ids,
  skillIds: ids,
  facts,
});

const learning = z.strictObject({
  id,
  title: text,
  institution: text.optional(),
  ...dates,
  status: z.enum(['in-progress', 'completed']).optional(),
  skillIds: ids,
  facts,
});

const contact = z.strictObject({
  name: text.optional(),
  email: z.email().optional(),
  phone: text.optional(),
  address: text.optional(),
  links: z.array(text).default([]),
});

const profileSchema = z.strictObject({
  localContact: contact.optional(),
  localOnly: z.array(text).default([]),
  skills: z.array(skill),
  roles: z.array(role),
  projects: z.array(project).default([]),
  education: z.array(learning),
  training: z.array(learning).default([]),
  certifications: z.array(learning).default([]),
  facts,
  interests: facts,
}).superRefine((profile, ctx) => {
  const seenIds = new Set<string>();
  const skillIds = new Set(profile.skills.map((entry) => entry.id));
  const roleIds = new Set(profile.roles.map((entry) => entry.id));
  const issue = (path: (string | number)[], message: string) => {
    ctx.addIssue({ code: 'custom', path, message });
  };

  const register = (value: string, path: (string | number)[]) => {
    if (seenIds.has(value)) issue(path, 'Duplicate ID');
    seenIds.add(value);
  };

  const checkReferences = (values: readonly string[], valid: Set<string>, path: (string | number)[]) => {
    values.forEach((value, index) => {
      if (!valid.has(value)) issue([...path, index], 'Unknown reference');
    });
  };

  const checkFacts = (entries: z.infer<typeof facts>, path: (string | number)[]) => {
    entries.forEach((entry, index) => {
      register(entry.id, [...path, index, 'id']);
      checkReferences(entry.skillIds, skillIds, [...path, index, 'skillIds']);
    });
  };

  const collections = ['skills', 'roles', 'projects', 'education', 'training', 'certifications'] as const;
  for (const collection of collections) {
    profile[collection].forEach((entry, index) => {
      const path = [collection, index];
      register(entry.id, [...path, 'id']);
      checkFacts(entry.facts, [...path, 'facts']);
      if ('skillIds' in entry) checkReferences(entry.skillIds, skillIds, [...path, 'skillIds']);
      if ('roleIds' in entry) checkReferences(entry.roleIds, roleIds, [...path, 'roleIds']);
    });
  }
  checkFacts(profile.facts, ['facts']);
  checkFacts(profile.interests, ['interests']);
});

type ReadonlySnapshot<T> = T extends object ? { readonly [K in keyof T]: ReadonlySnapshot<T[K]> } : T;

export type CareerProfile = ReadonlySnapshot<z.infer<typeof profileSchema>>;

export class ProfileError extends Error {}

function freezeSnapshot<T>(value: T): ReadonlySnapshot<T> {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freezeSnapshot(child);
    Object.freeze(value);
  }
  return value as ReadonlySnapshot<T>;
}

export function parseProfile(source: string): CareerProfile {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    const location = error instanceof SyntaxError
      ? error.message.match(/(?:at position \d+|at line \d+ column \d+)/)?.[0]
      : undefined;
    throw new ProfileError(location ? `Invalid profile JSON ${location}.` : 'Invalid profile JSON.');
  }

  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue.path.join('.') || 'profile';
    const message = issue.code === 'custom' ? issue.message : 'Invalid or unexpected field';
    throw new ProfileError(`${path}: ${message}.`);
  }
  return freezeSnapshot(parsed.data);
}

export async function loadProfile(path: string): Promise<CareerProfile> {
  let source: string;
  try {
    source = await readFile(path, 'utf8');
  } catch {
    throw new ProfileError('Career profile file is missing or unreadable.');
  }
  return parseProfile(source);
}
