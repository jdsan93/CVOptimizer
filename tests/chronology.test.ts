import { expect, test } from 'vitest';
import { orderChronologically } from '../src/chronology.ts';
import type { ResumeContent, ResumeDetail, ResumeEntry } from '../src/resume-content.ts';

function detail(id: string, relevance: ResumeDetail['relevance']): ResumeDetail {
  return { sourceIds: [id], text: id, relevance, priority: 0, optional: false };
}

function entry(id: string, date: string | undefined, relevance: ResumeDetail['relevance']): ResumeEntry {
  return { sourceId: id, heading: id, endDate: date, details: [detail(id + '-fact', relevance)] };
}

function content(experience: ResumeEntry[], education: ResumeEntry[] = [entry('later-school', '2020', 3), entry('earlier-school', '2010', 0)]): ResumeContent {
  return { language: 'en', experience, education, expertise: [], profile: [] };
}

const names = (entries: ResumeEntry[]) => entries.map((item) => item.sourceId);

test('uses the more relevant retained work extreme to order both sections', () => {
  const early = entry('old', '2017-02', 3);
  const middle = entry('middle', '2020-06', 3);
  const late = entry('new', '2025-09', 2);
  let result = orderChronologically(content([late, early, middle]));
  expect(names(result.experience)).toEqual(['old', 'middle', 'new']);
  expect(names(result.education)).toEqual(['earlier-school', 'later-school']);

  result = orderChronologically(content([late, { ...middle, details: [detail('retained-middle', 1)] }]));
  expect(names(result.experience)).toEqual(['new', 'middle']);
  expect(names(result.education)).toEqual(['later-school', 'earlier-school']);
});

test('recalculates once retained evidence changes and ignores a role rating supported by excluded facts', () => {
  const old: ResumeEntry = {
    ...entry('old', '2017', 1),
    details: [detail('strong-fact', 3), detail('retained-fact', 1)],
    headerSelection: { relevance: 3, priority: 0, optional: false },
    recordRating: { id: 'old', relevance: 3, evidenceIds: ['strong-fact'] },
  };
  const recent = entry('new', '2025', 2);
  expect(names(orderChronologically(content([recent, old])).experience)).toEqual(['old', 'new']);
  const trimmed = { ...old, details: [old.details[1]] };
  const result = orderChronologically(content([trimmed, recent]));
  expect(names(result.experience)).toEqual(['new', 'old']);
  expect(names(result.education)).toEqual(['later-school', 'earlier-school']);
});

test('handles ongoing, partial, equal and undated entries without changing the source order', () => {
  const working = { ...entry('current', undefined, 2), ongoing: true, startDate: '2021' };
  const previous = entry('past', '2024-06', 2);
  const partial = entry('year-only', '2024', 1);
  const unknown = entry('unknown-date', undefined, 3);
  const selected = content([partial, previous, unknown, working], [entry('second-school', '2020', 3), entry('first-school', '2020', 0), unknown]);
  const ordered = orderChronologically(selected);
  expect(names(ordered.experience)).toEqual(['current', 'past', 'year-only', 'unknown-date']);
  expect(names(ordered.education)).toEqual(['second-school', 'first-school', 'unknown-date']);
  expect(names(selected.experience)).toEqual(['year-only', 'past', 'unknown-date', 'current']);
  expect(names(orderChronologically(content([unknown])).education)).toEqual(['later-school', 'earlier-school']);
});

test('compares the strongest work entry at each shared date extreme', () => {
  const entries = [entry('old-less-relevant', '2017', 0), entry('new', '2024', 2), entry('old-most-relevant', '2017', 3)];
  expect(names(orderChronologically(content(entries)).experience)).toEqual(['old-most-relevant', 'old-less-relevant', 'new']);
});
