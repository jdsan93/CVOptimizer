import type { ResumeContent, ResumeEntry } from './resume-content.ts';

type DateKey = { ongoing: true } | { ongoing: false; parts: number[] };
type Direction = 1 | -1;

function dateKey(entry: ResumeEntry): DateKey | undefined {
  if (entry.ongoing || entry.status === 'in-progress') return { ongoing: true };
  const date = entry.endDate ?? entry.startDate;
  return date ? { ongoing: false, parts: date.split('-').map(Number) } : undefined;
}

function compareDates(first: DateKey | undefined, second: DateKey | undefined, direction: Direction): number {
  if (!first || !second) return Number(first === undefined) - Number(second === undefined);
  if (first.ongoing || second.ongoing) return (Number(first.ongoing) - Number(second.ongoing)) * direction;

  const shared = Math.min(first.parts.length, second.parts.length);
  for (let index = 0; index < shared; index += 1) {
    const difference = first.parts[index] - second.parts[index];
    if (difference !== 0) return difference * direction;
  }
  return second.parts.length - first.parts.length;
}

export function retainedRelevance(entry: ResumeEntry): number {
  const retained = new Set([entry.sourceId, ...entry.details.flatMap((detail) => detail.sourceIds)]);
  const rating = entry.recordRating;
  const hasRatingEvidence = rating?.evidenceIds.every((id) => retained.has(id));
  const retainedRating = rating && rating.evidenceIds.length > 0 && hasRatingEvidence ? rating.relevance : 0;
  const headerRelevance = hasRatingEvidence === false ? 0 : entry.headerSelection?.relevance ?? 0;
  return Math.max(retainedRating, headerRelevance, ...entry.details.map((detail) => detail.relevance));
}

function sortEntries(entries: ResumeEntry[], direction: Direction, useRelevance: boolean): ResumeEntry[] {
  return entries.map((entry) => ({ entry, date: dateKey(entry) }))
    .sort((first, second) => (
      compareDates(first.date, second.date, direction)
      || (useRelevance ? retainedRelevance(second.entry) - retainedRelevance(first.entry) : 0)
      || (first.entry.profileOrder ?? 0) - (second.entry.profileOrder ?? 0)
    ))
    .map(({ entry }) => entry);
}

export function orderChronologically(content: ResumeContent): ResumeContent {
  const oldestFirst = sortEntries(content.experience, 1, true);
  const newestFirst = sortEntries(content.experience, -1, true);
  const oldest = oldestFirst[0];
  const newest = newestFirst[0];
  const preferOldest = oldest && newest && retainedRelevance(oldest) > retainedRelevance(newest);
  return {
    ...content,
    experience: preferOldest ? oldestFirst : newestFirst,
    education: sortEntries(content.education, preferOldest ? 1 : -1, false),
  };
}
