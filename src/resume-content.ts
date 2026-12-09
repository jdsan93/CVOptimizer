import { aiCourseId, indexCareerSources } from './career-sources.ts';
import type { CareerFact, CareerRecord } from './career-sources.ts';
import { wordingKey } from './matcher.ts';
import type { MatchPlan, ResumeLanguage, Selection, SelectionPlan } from './matcher.ts';
import type { CareerProfile } from './profile.ts';
import { MatchingError } from './responses.ts';
import { buildSkillIndex, defaultSkillLabel, normalizeSkillName } from './skill-index.ts';

export const resumeSections = {
  profile: 'Profile',
  expertise: 'Areas of Expertise',
  experience: 'Professional Experience',
  education: 'Education',
} as const;

type Priority = Pick<Selection, 'relevance' | 'priority' | 'optional'>;

export interface ResumeDetail extends Priority {
  sourceIds: string[];
  text: string;
  shortText?: string;
  recordId?: string;
}

export interface ResumeEntry {
  sourceId: string;
  heading: string;
  profileOrder?: number;
  affiliation?: string;
  startDate?: string;
  endDate?: string;
  ongoing?: boolean;
  status?: 'in-progress' | 'completed';
  headerSelection?: Priority;
  recordRating?: SelectionPlan['ratings'][number];
  details: ResumeDetail[];
}

export interface ResumeContent {
  language: ResumeLanguage;
  profile: ResumeDetail[];
  expertise: ResumeDetail[];
  experience: ResumeEntry[];
  education: ResumeEntry[];
}

export type ExpandResume = (
  content: ResumeContent, consider: (candidate: ResumeContent) => 'skip' | 'keep' | 'done',
) => void;

class MissingWordingError extends MatchingError {}

export function byRelevance(first: Priority, second: Priority): number {
  return second.relevance - first.relevance || first.priority - second.priority;
}

function makeEntry(record: Exclude<CareerRecord, { kind: 'skill' }>, heading: string): ResumeEntry {
  const { entry } = record;
  return {
    sourceId: entry.id,
    heading,
    affiliation: 'organization' in entry ? entry.organization : 'institution' in entry ? entry.institution : undefined,
    startDate: entry.startDate,
    endDate: entry.endDate,
    ongoing: entry.ongoing,
    status: 'status' in entry ? entry.status : undefined,
    details: [],
  };
}

function priorityOf(item: Selection): Priority {
  return { relevance: item.relevance, priority: item.priority, optional: item.optional };
}

type FactWording = (fact: CareerFact, short?: boolean) => Pick<ResumeDetail, 'text' | 'shortText'>;

function keepDeliveryAndVerificationTogether(
  entry: ResumeEntry, project: CareerProfile['projects'][number], readFact: FactWording,
) {
  if (!project.facts.some((fact) => fact.kind === 'ai-assisted-work')) return;
  const selected = entry.details.filter((detail) => detail.recordId === project.id);
  const priority = selected[0] ?? (entry.sourceId === project.id ? entry.headerSelection : undefined);
  if (!priority) return;

  const delivery = project.facts.filter((fact) => fact.kind === 'delivery');
  const verification = project.facts.filter((fact) => fact.kind === 'verification');
  const useSelectedOrFirst = (facts: readonly CareerProfile['facts'][number][]) => {
    const found = facts.filter((fact) => selected.some((detail) => detail.sourceIds.includes(fact.id)));
    return found.length > 0 ? found : facts.slice(0, 1);
  };
  if (delivery.length === 0 || verification.length === 0) return;

  const group = [...useSelectedOrFirst(delivery), ...useSelectedOrFirst(verification)];
  const identifiers = group.map((fact) => fact.id);
  const parts = group.map((fact) => {
    return selected.find((detail) => detail.sourceIds.includes(fact.id)) ?? readFact(fact);
  });
  const combined = parts.map(({ text }) => text).join(' ');
  const short = parts.map((part) => part.shortText ?? part.text).join(' ');
  entry.details = entry.details.filter((detail) => !detail.sourceIds.some((id) => identifiers.includes(id)));
  entry.details.push({
    relevance: priority.relevance,
    priority: priority.priority,
    optional: priority.optional,
    recordId: project.id,
    sourceIds: identifiers,
    text: combined,
    shortText: short === combined ? undefined : short,
  });
  entry.details.sort(byRelevance);
}

export function assembleResume(profile: CareerProfile, plan: SelectionPlan | MatchPlan, posting = ''): ResumeContent {
  const localized = 'wording' in plan ? plan : undefined;
  const display = (original: string, ...reference: Parameters<typeof wordingKey>) => {
    if (!localized) return original;
    const text = localized.wording.get(wordingKey(...reference));
    if (text === undefined) throw new MissingWordingError('The model omitted wording for a selected résumé field.');
    return text;
  };
  const readFact: FactWording = (fact, short) => {
    const shortText = fact.shortText && display(fact.shortText, fact.id, 'shortFact');
    if (short && shortText) return { text: shortText };
    return { text: display(fact.text, fact.id, 'fact'), shortText };
  };
  const sources = indexCareerSources(profile);
  const profileOrder = new Map([...sources.byId.keys()].map((id, index) => [id, index]));
  const skillIndex = buildSkillIndex(profile);
  const ratings = new Map(plan.ratings.map((rating) => [rating.id, rating]));
  const content: ResumeContent = { language: localized?.language ?? 'en', profile: [], expertise: [], experience: [], education: [] };
  const entries = { experience: new Map<string, ResumeEntry>(), education: new Map<string, ResumeEntry>() };
  const selectedSources = new Set<string>();
  const mentionedTechnologies = new Set<string>();

  for (const item of [...plan.selection].sort(byRelevance)) {
    const source = sources.facts.get(item.sourceId);
    const record = source?.owner ?? sources.byId.get(item.sourceId);
    const selectionKey = `${item.section}:${item.sourceId}`;
    if (selectedSources.has(selectionKey)) continue;
    selectedSources.add(selectionKey);
    const priority = priorityOf(item);
    const detail = (text: string, shortText?: string): ResumeDetail => ({
      ...priority, text, sourceIds: [item.sourceId], recordId: record?.entry.id,
      shortText,
    });

    if (item.section === 'profile' && source) {
      const { text, shortText } = readFact(source.fact, item.short);
      content.profile.push(detail(text, shortText));
      continue;
    }
    if (item.section === 'expertise' && record?.kind === 'skill') {
      const skill = record.entry;
      const workEvidence = skillIndex.bySkill.get(skill.id)?.filter(({ kind }) => kind === 'role' || kind === 'project') ?? [];
      const directFacts = [...skill.facts, ...profile.facts.filter((fact) => fact.skillIds.includes(skill.id))]
        .filter((fact) => fact.kind !== 'training');
      if (workEvidence.length === 0 && directFacts.length === 0 && !skill.strength) continue;

      if (!localized && item.alias && ![skill.name, ...skill.aliases].includes(item.alias)) {
        throw new MatchingError('The selected skill label is not approved.');
      }
      const name = item.alias ?? localized?.defaultSkillLabels.get(skill.id) ?? defaultSkillLabel(skill, posting);
      content.expertise.push({
        ...detail(display(name, skill.id, 'skillLabel', name)),
        relevance: ratings.get(skill.id)?.relevance ?? item.relevance,
        sourceIds: [skill.id, ...directFacts.map(({ id }) => id), ...workEvidence.map(({ id }) => id)],
      });
      continue;
    }

    if (!record || record.kind === 'skill' || item.section === 'profile' || item.section === 'expertise') {
      throw new MatchingError('The selected source could not be assembled.');
    }
    const visibleText = source && (item.short && source.fact.shortText ? source.fact.shortText : source.fact.text);
    if (item.section === 'experience' && visibleText) {
      const names = visibleText.replace(/^technologies\s*:\s*/iu, '').replace(/\.$/u, '').split(/[,;|]/u);
      const technologyIds = names.map((name) => skillIndex.byName.get(normalizeSkillName(name)));
      if (technologyIds.every((ids) => ids?.length === 1)) {
        const ids = technologyIds.flatMap((matches) => matches ?? []);
        if (ids.every((id) => mentionedTechnologies.has(id))) continue;
        for (const id of ids) mentionedTechnologies.add(id);
      }
    }
    const roleId = record.kind === 'project' ? item.roleId ?? record.entry.roleIds[0] : undefined;
    const parent = roleId ? sources.byId.get(roleId) : undefined;
    const owner = parent?.kind === 'role' ? parent : record;
    const group = entries[item.section];
    let entry = group.get(owner.entry.id);
    if (!entry) {
      entry = makeEntry(owner, display(owner.entry.title, owner.entry.id, 'title'));
      entry.profileOrder = profileOrder.get(owner.entry.id);
      entry.recordRating = ratings.get(owner.entry.id);
      group.set(owner.entry.id, entry);
      content[item.section].push(entry);
    }

    if (source) {
      const { text, shortText } = readFact(source.fact, item.short);
      entry.details.push(detail(text, shortText));
    } else if (owner.entry.id === record.entry.id) {
      entry.headerSelection ??= priority;
    } else {
      entry.details.push(detail(display(record.entry.title, record.entry.id, 'title')));
    }
  }

  content.expertise.sort(byRelevance);
  for (const entry of content.experience) {
    const selectedRecords = new Set([entry.sourceId, ...entry.details.map((detail) => detail.recordId)]);
    for (const recordId of selectedRecords) {
      const record = recordId ? sources.byId.get(recordId) : undefined;
      if (record?.kind === 'project') keepDeliveryAndVerificationTogether(entry, record.entry, readFact);
    }
  }
  return content;
}

export function expandResume(profile: CareerProfile, plan: MatchPlan, posting: string): ExpandResume {
  return (content, consider) => {
    const detailSources = (details: ResumeDetail[]) => details.flatMap((detail) => detail.sourceIds);
    const entrySources = (entries: ResumeEntry[]) => entries.flatMap((entry) => [
      ...(entry.headerSelection ? [entry.sourceId] : []), ...detailSources(entry.details),
    ]);
    const retained = {
      profile: new Set(detailSources(content.profile)),
      expertise: new Set(content.expertise.map((detail) => detail.sourceIds[0])),
      experience: new Set(entrySources(content.experience)),
      education: new Set(entrySources(content.education)),
    };
    const shortenedSources = (details: ResumeDetail[]) => new Set(detailSources(
      details.filter((detail) => detail.text === detail.shortText),
    ));
    const shortened = {
      profile: shortenedSources(content.profile),
      expertise: new Set<string>(),
      experience: shortenedSources(content.experience.flatMap((entry) => entry.details)),
      education: shortenedSources(content.education.flatMap((entry) => entry.details)),
    };
    const selection = plan.selection.filter((item) => retained[item.section].has(item.sourceId))
      .map((item) => shortened[item.section].has(item.sourceId) && plan.wording.has(wordingKey(item.sourceId, 'shortFact'))
        ? { ...item, short: true } : item);
    const used = new Set(Object.values(retained).flatMap((ids) => [...ids]));
    const tryAdding = (items: Selection[], wording = plan.wording) => {
      const additions = items.filter((item) => !used.has(item.sourceId));
      if (additions.length === 0) return 'skip';
      let candidate: ResumeContent;
      try {
        candidate = assembleResume(profile, { ...plan, wording, selection: [...selection, ...additions] }, posting);
      } catch (error) {
        if (error instanceof MissingWordingError) return 'skip';
        throw error;
      }
      const decision = consider(candidate);
      if (decision === 'keep') {
        selection.push(...additions);
        for (const item of additions) used.add(item.sourceId);
      }
      return decision;
    };

    for (const item of [...(plan.alternates ?? [])].sort(byRelevance)) {
      if (tryAdding([item]) === 'done') return;
    }

    const course = profile.training.find(({ id }) => id === aiCourseId);
    if (!course) return;
    const courseSelection = (sourceId: string): Selection => ({
      sourceId, section: 'education', relevance: 0, priority: 0, optional: true, short: false,
    });
    const titleKey = wordingKey(course.id, 'title');
    const courseWording = new Map(plan.wording);
    if (!courseWording.has(titleKey)) courseWording.set(titleKey, course.title);
    const fact = course.facts.find(({ id, shortText }) => !used.has(id) && plan.wording.has(wordingKey(id, 'fact'))
      && (!shortText || plan.wording.has(wordingKey(id, 'shortFact'))));
    if (fact && tryAdding([courseSelection(fact.id)], courseWording) !== 'skip') return;
    tryAdding([courseSelection(course.id)], courseWording);
  };
}
