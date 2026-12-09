import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, test, vi } from 'vitest';
import { aiCourseId } from '../src/career-sources.ts';
import { generateResume } from '../src/generate.ts';
import { parseProfile } from '../src/profile.ts';
import { assembleResume } from '../src/resume-content.ts';
import type { ResumeContent, ResumeDetail } from '../src/resume-content.ts';
import { assertPageCount, renderResumePdf } from '../src/resume-pdf.ts';
import { fictionalProfile, pick } from './support/resume.ts';

const halfPageBaseline = 398; // A US Letter midpoint of 396 points, allowing two points for descenders.

async function inspectPdf(pdf: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(pdf), useSystemFonts: true });
  const doc = await task.promise;
  try {
    const pages: string[] = [];
    const lastBaselines: number[] = [];
    const pageLines: { text: string; baseline: number; right: number }[][] = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const text = await page.getTextContent();
      const lines: (typeof pageLines)[number] = [];
      for (const item of text.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [, , , , x, y] = item.transform;
        const right = x + item.width;
        expect(x).toBeGreaterThanOrEqual(42);
        expect(right).toBeLessThanOrEqual(571);
        expect(y).toBeGreaterThanOrEqual(41);
        expect(y + item.height).toBeLessThanOrEqual(751);
        const prior = lines.at(-1);
        if (prior && Math.abs(prior.baseline - y) < 0.1) {
          expect(x).toBeGreaterThanOrEqual(prior.right - 0.1);
          prior.text += ` ${item.str.trim()}`;
          prior.right = right;
        } else {
          if (prior) expect(prior.baseline - y).toBeGreaterThanOrEqual(7);
          lines.push({ text: item.str.trim(), baseline: y, right });
        }
      }
      pageLines.push(lines);
      pages.push(lines.map((line) => line.text).join('\n'));
      lastBaselines.push(lines.at(-1)?.baseline ?? Infinity);
    }
    return { pages, pageLines, lastBaselines, text: pages.join('\n') };
  } finally {
    await task.destroy();
  }
}

function line(index: number, option: Partial<ResumeDetail> = {}): ResumeDetail {
  return { sourceIds: [`fact-${index}`], text: `Evidence ${index} demonstrates meaningful work for this role.`,
    relevance: 3, priority: index, optional: false, ...option };
}

test('renders a readable one-page résumé with selectable headings and local-only contacts', async () => {
  const profile = await fictionalProfile();
  const content = assembleResume(profile, { ratings: [], selection: [
    pick('profile', 'frontend-scope'), pick('expertise', 'tailwind-css'),
    pick('experience', 'customer-portal-interface'), pick('education', 'information-systems-degree'),
  ] });
  const result = await inspectPdf(await renderResumePdf(content, profile.localContact));
  expect(result.pages).toHaveLength(1);
  for (const text of ['Morgan Example', 'morgan@example.test', 'Profile', 'Areas of Expertise', 'Professional Experience', 'Education', 'Tailwind CSS', 'Frontend Engineer']) {
    expect(result.text).toContain(text);
  }
});

test('renders a standalone project organization and dates beneath its title', async () => {
  const profile = parseProfile(JSON.stringify({
    skills: [], roles: [], education: [],
    projects: [{
      id: 'appointment-tool', title: 'Appointment Assistant', organization: 'Example Clinic',
      startDate: '2026-02', ongoing: true,
      facts: [{ id: 'appointment-tool-design', text: 'Designed appointment routing.' }],
    }],
  }));
  const content = assembleResume(profile, { ratings: [], selection: [pick('experience', 'appointment-tool-design')] });
  const result = await inspectPdf(await renderResumePdf(content));
  expect(result.text).toContain('Appointment Assistant\nExample Clinic | 2026-02 – Present');
});

test('justifies wrapped body text in every section and leaves paragraph endings at their natural width', async () => {
  const paragraph = (index: number, marker: string) => line(index, {
    text: marker + ' and verified customer-facing interfaces with automated checks. '.repeat(5) + 'Final line.',
  });
  const result = await inspectPdf(await renderResumePdf({
    language: 'en',
    profile: [paragraph(0, 'Profile marker')],
    expertise: [paragraph(1, 'Expertise marker')],
    experience: [{ sourceId: 'work', heading: 'Engineering', details: [paragraph(2, 'Experience marker')] }],
    education: [{ sourceId: 'school', heading: 'Degree', details: [paragraph(3, 'Education marker')] }],
  }));
  const [lines] = result.pageLines;
  for (const section of ['Profile', 'Expertise', 'Experience', 'Education']) {
    const start = lines.findIndex((line) => line.text.includes(`${section} marker`));
    const end = lines.findIndex((line, index) => index > start && line.text.endsWith('Final line.'));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    for (const wrapped of lines.slice(start, end)) {
      expect(Math.abs(wrapped.right - 564)).toBeLessThan(1);
    }
    expect(lines[end].right).toBeLessThan(500);
  }
});

test.each([
  { language: 'en', headings: ['Profile', 'Areas of Expertise', 'Professional Experience', 'Education'], status: 'in progress', present: 'Present' },
  { language: 'es', headings: ['Perfil', 'Áreas de especialización', 'Experiencia profesional', 'Educación'], status: 'en curso', present: 'Actualidad' },
] as const)('renders headings, status, and dates in $language', async ({ language, headings, status, present }) => {
  const pdf = await renderResumePdf({ language, profile: [], expertise: [], experience: [], education: [
    { sourceId: 'course', heading: 'PDFKit', startDate: '2024-09', status: 'in-progress', details: [] },
  ] });
  const result = await inspectPdf(pdf);
  for (const text of [...headings, `PDFKit (${status})`, `2024-09 – ${present}`]) {
    expect(result.text).toContain(text);
  }
});

test('fits the actual Spanish wording and trims optional text before adding a second page', async () => {
  const document = (language: ResumeContent['language'], text: string, count: number): ResumeContent => ({
    language, profile: [], expertise: [], education: [],
    experience: [{ sourceId: 'work', heading: language === 'es' ? 'Ingeniería' : 'Engineering', details: [
      ...Array.from({ length: count }, (_, index) => line(index, { text: `${text} ${index}.` })),
      line(count, { text: 'Descripción secundaria extensa. '.repeat(50), optional: true, relevance: 0,
        shortText: 'Síntesis secundaria.' }),
    ] }],
  });
  const english = 'Verified survey results with tests in staging';
  const spanish = 'Verificó los resultados del cuestionario mediante pruebas automatizadas en un entorno de preproducción';
  const shortened = await inspectPdf(await renderResumePdf(document('es', spanish, 12)));
  expect(shortened.pages).toHaveLength(1);
  expect(shortened.text).toContain('Síntesis secundaria.');
  expect(shortened.text).not.toContain('Descripción secundaria extensa.');

  const compactEnglish = document('en', english, 30);
  compactEnglish.experience[0].details.pop();
  expect((await inspectPdf(await renderResumePdf(compactEnglish))).pages).toHaveLength(1);
  const expanded = await inspectPdf(await renderResumePdf(document('es', spanish, 30)));
  expect(expanded.pages).toHaveLength(2);
  expect(expanded.lastBaselines[1]).toBeLessThanOrEqual(halfPageBaseline);
  expect(expanded.text).toMatch(/preproducción\s+29\./);
  expect(expanded.text).not.toContain('Síntesis secundaria.');
  expect(expanded.text).toContain('Educación');
});

test('trims optional reviewed text first and recomputes chronology after a cut', async () => {
  const content: ResumeContent = {
    language: 'en',
    profile: [], expertise: [], education: [
      { sourceId: 'early-school', heading: 'Early school', endDate: '2010', details: [] },
      { sourceId: 'late-school', heading: 'Late school', endDate: '2020', details: [] },
    ],
    experience: [
      { sourceId: 'old', heading: 'Old role', endDate: '2017', details: [
        line(0, { relevance: 1 }),
        line(1, { text: 'Removed early proof '.repeat(1200), optional: true }),
      ] },
      { sourceId: 'new', heading: 'New role', endDate: '2025', details: [
        line(2, { relevance: 2 }),
        line(3, { text: 'Long optional detail '.repeat(600), shortText: 'Short optional detail.', optional: true, relevance: 0 }),
      ] },
    ],
  };
  const result = await inspectPdf(await renderResumePdf(content));
  expect(result.pages).toHaveLength(1);
  expect(result.text).toContain('Short optional detail.');
  expect(result.text).not.toContain('Removed early proof');
  expect(result.text.indexOf('New role')).toBeLessThan(result.text.indexOf('Old role'));
  expect(result.text.indexOf('Late school')).toBeLessThan(result.text.indexOf('Early school'));
});

test('adds a second page if core evidence still needs it and never exports a third', async () => {
  const content = (count: number): ResumeContent => ({
    language: 'en', profile: [], expertise: [], education: [],
    experience: [{ sourceId: 'engineer', heading: 'Engineer', details: Array.from({ length: count }, (_, index) => line(index)) }],
  });
  const fitsTwo = await inspectPdf(await renderResumePdf(content(55)));
  expect(fitsTwo.pages).toHaveLength(2);
  expect(fitsTwo.lastBaselines[1]).toBeLessThanOrEqual(halfPageBaseline);
  expect(fitsTwo.text).toContain('Evidence 54');

  const overflowsTwo = await inspectPdf(await renderResumePdf(content(140)));
  expect(overflowsTwo.pages).toHaveLength(2);
  expect(overflowsTwo.text).toContain('Evidence 0');
  expect(overflowsTwo.text).not.toContain('Evidence 139');
  expect(overflowsTwo.text).toContain('Education');
});

test.each([
  { count: 10, recommend: true, pages: 1, course: false },
  { count: 40, recommend: true, pages: 2, course: false },
  { count: 40, recommend: false, pages: 2, course: true },
])('uses the same Spanish match to generate $pages pages with course=$course', async ({ count, recommend, pages, course }) => {
  const primary = Array.from({ length: count }, (_, index) => ({
    id: `work-${index}`, text: `Maintained customer interface ${index}.`,
  }));
  const secondary = { id: 'review', text: 'Reviewed interface changes with the support team.' };
  const backups = Array.from({ length: 8 }, (_, index) => ({
    id: `backup-${index}`, text: `Alternate ${index}. ` + 'Verified response times in automated staging tests. '.repeat(10),
  }));
  const training = { id: 'course-fact', text: 'Practiced testing automated workflows.' };
  const profile = parseProfile(JSON.stringify({
    skills: [], education: [],
    roles: [{ id: 'role', title: 'Engineer', organization: 'Example Studio', facts: [...primary, secondary, ...backups] }],
    training: [{ id: aiCourseId, title: 'AI development course', status: 'in-progress', facts: [training] }],
  }));
  const complete = vi.fn(async () => JSON.stringify({
    ratings: [{ id: 'role', relevance: 3 }, { id: aiCourseId, relevance: 0 }],
    selection: [
      ...primary.map(({ id }, index) => pick('experience', id, { priority: index, relevance: 3 })),
      pick('experience', secondary.id, { optional: true, relevance: 1 }),
    ],
    alternates: recommend ? backups.map(({ id }, index) =>
      pick('experience', id, { priority: index, relevance: 2 })).reverse() : [],
    postingAssessment: { allSubstantiveTextIsSpanish: true },
    wording: { language: 'es', items: [
      { sourceId: 'role', field: 'title', text: 'Ingeniería' },
      { sourceId: aiCourseId, field: 'title', text: 'Curso de desarrollo con IA' },
      { sourceId: training.id, field: 'fact', text: 'Practicó pruebas de flujos de trabajo automatizados.' },
      { sourceId: secondary.id, field: 'fact', text: 'Revisó cambios de interfaz con el equipo de soporte.' },
      ...primary.map(({ id }, index) => ({ sourceId: id, field: 'fact', text: `Mantuvo la interfaz ${index}.` })),
      ...backups.map(({ id }, index) => ({
        sourceId: id, field: 'fact', text: `Alternativa ${index}. `
          + 'Verificó los tiempos de respuesta con pruebas en un entorno de preproducción. '.repeat(10),
      })),
    ] },
  }));
  const publish = vi.fn(async (_pdf: Buffer) => '/tmp/fictional-resume.pdf');
  await generateResume({ posting: 'Mantener interfaces de clientes.', profile }, { responses: { complete }, publish });

  expect(complete).toHaveBeenCalledOnce();
  expect(publish).toHaveBeenCalledOnce();
  const [pdf] = publish.mock.calls[0];
  const result = await inspectPdf(pdf);
  expect(result.pages).toHaveLength(pages);
  expect(result.text).toContain('Revisó cambios de interfaz');
  if (pages === 2) expect(result.lastBaselines[1]).toBeLessThanOrEqual(halfPageBaseline);
  if (pages === 2 && recommend) {
    expect(result.text).toContain('Alternativa 0.');
    expect(result.text).not.toContain('Alternativa 7.');
  } else {
    expect(result.text).not.toContain('Alternativa 0.');
  }
  if (course) {
    expect(result.pages[1]).toContain('Curso de desarrollo con IA (en curso)');
    expect(result.pages[1]).toContain('Practicó pruebas de flujos de trabajo automatizados.');
  } else {
    expect(result.text).not.toContain('Curso de desarrollo con IA');
  }
});

test('reports unfit content and rejects an unexpected rendered page count', async () => {
  const content: ResumeContent = {
    language: 'en', profile: [line(0, { text: 'Unfit essential evidence '.repeat(3000) })], expertise: [], education: [], experience: [],
  };
  await expect(renderResumePdf(content)).rejects.toThrow(/cannot fit/i);
  expect(() => assertPageCount(2, 3)).toThrow(/page count/i);
});
