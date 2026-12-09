import PDFDocument from 'pdfkit';
import { orderChronologically, retainedRelevance } from './chronology.ts';
import type { CareerProfile } from './profile.ts';
import type { ProgressReporter } from './progress.ts';
import { resumeSections } from './resume-content.ts';
import type { ExpandResume, ResumeContent, ResumeDetail, ResumeEntry } from './resume-content.ts';

export class OutputError extends Error {}

const margin = 48;
const bulletIndent = 9;
const bulletTextIndent = 18;
const lineGap = 2;
const bodyColor = '#182333';
const headingColor = '#18364C';
const secondaryColor = '#425266';
const pdfStrings = {
  en: { sections: resumeSections, inProgress: 'in progress', present: 'Present', title: 'Résumé' },
  es: { sections: { profile: 'Perfil', expertise: 'Áreas de especialización', experience: 'Experiencia profesional', education: 'Educación' },
    inProgress: 'en curso', present: 'Actualidad', title: 'Currículum' },
} as const;

interface TextLine {
  text: string;
  size: number;
  before: number;
  font: 'Helvetica' | 'Helvetica-Bold';
  color: string;
  align?: 'justify';
  bullet?: boolean;
  sectionRule?: boolean;
}

interface PlacedLine extends TextLine {
  top: number;
}

interface PdfPage {
  lines: PlacedLine[];
  height: number;
}
type Contact = CareerProfile['localContact'];
type PdfStrings = (typeof pdfStrings)[ResumeContent['language']];

const body = (text: string, before = 3): TextLine => ({ text, before, size: 10.5, font: 'Helvetica', color: bodyColor });
const paragraph = (text: string): TextLine => ({ ...body(text), align: 'justify' });
const heading = (text: string, size: number, before: number): TextLine => ({
  text, size, before, font: 'Helvetica-Bold', color: headingColor,
});

function displayDates(entry: ResumeEntry, strings: PdfStrings): string | undefined {
  const end = entry.ongoing || entry.status === 'in-progress' ? strings.present : entry.endDate;
  return entry.startDate && end ? `${entry.startDate} – ${end}` : end ?? entry.startDate;
}

function entryHeading(entry: ResumeEntry, strings: PdfStrings): TextLine {
  const text = entry.status === 'in-progress' ? `${entry.heading} (${strings.inProgress})` : entry.heading;
  return heading(text, 10.5, 7);
}

function detailLine(text: string, work: boolean): TextLine {
  return { ...paragraph(text), bullet: work };
}

function entryGroups(entry: ResumeEntry, work: boolean, strings: PdfStrings): TextLine[][] {
  const header = [entryHeading(entry, strings)];
  const subtitle = [entry.affiliation, displayDates(entry, strings)].filter(Boolean).join('  |  ');
  if (subtitle) header.push({ ...body(subtitle, 1), size: 9.5, color: secondaryColor });
  const details = entry.details.map(({ text }) => detailLine(text, work));
  if (details.length > 0) header.push(details[0]);
  return [header, ...details.slice(1).map((detail) => [detail])];
}

function pageGroups(content: ResumeContent, contact: Contact): TextLine[][] {
  const ordered = orderChronologically(content);
  const strings = pdfStrings[content.language];
  const groups: TextLine[][] = [];
  const contactLines: TextLine[] = [];
  if (contact?.name) contactLines.push(heading(contact.name, 21, 0));
  const contactDetails = [contact?.email, contact?.phone, contact?.address, ...(contact?.links ?? [])].filter(Boolean);
  if (contactDetails.length > 0) {
    contactLines.push({ ...body(contactDetails.join('  |  '), 2), size: 9.5, color: secondaryColor });
  }
  if (contactLines.length > 0) groups.push(contactLines);

  const sections: [string, TextLine[][]][] = [
    [strings.sections.profile, ordered.profile.map((detail) => [paragraph(detail.text)])],
    [strings.sections.expertise, ordered.expertise.length > 0 ? [[paragraph(ordered.expertise.map((detail) => detail.text).join('  •  '))]] : []],
    [strings.sections.experience, ordered.experience.flatMap((entry) => entryGroups(entry, true, strings))],
    [strings.sections.education, ordered.education.flatMap((entry) => entryGroups(entry, false, strings))],
  ];
  for (const [title, sectionGroups] of sections) {
    const [first, ...rest] = sectionGroups;
    groups.push([{ ...heading(title, 12, 11), sectionRule: true }, ...(first ?? [])], ...rest);
  }
  return groups;
}

function configure(doc: PDFKit.PDFDocument, line: TextLine): PDFKit.Mixins.TextOptions {
  doc.font(line.font).fontSize(line.size).fillColor(line.color);
  return { align: line.align, lineGap, width: doc.page.width - 2 * margin - (line.bullet ? bulletTextIndent : 0) };
}

function measureLine(doc: PDFKit.PDFDocument, line: TextLine): number {
  return doc.heightOfString(line.text, configure(doc, line));
}

function placeGroups(
  doc: PDFKit.PDFDocument, groups: TextLine[][], pageLimit: number, minimumSecondPage = 0,
): PdfPage[] | undefined {
  const availableHeight = doc.page.height - 2 * margin;
  let totalHeight = 0;
  const measured = groups.map((group) => {
    const lines = group.map((line) => {
      const height = measureLine(doc, line);
      totalHeight += line.before + height;
      return { line, height };
    });
    return { lines, end: totalHeight };
  });
  const place = (blocks: typeof measured): PdfPage => {
    let top = margin;
    const lines = blocks.flatMap((block) => block.lines.map(({ line, height }) => {
      const placed = { ...line, top: top + line.before };
      top = placed.top + height;
      return placed;
    }));
    return { lines, height: top - margin };
  };

  if (totalHeight <= availableHeight) return [place(measured)];
  if (pageLimit === 1) return undefined;
  const lastGroupOnFirstPage = measured.findLastIndex(({ end }) => {
    const secondPageHeight = totalHeight - end;
    return end <= availableHeight && secondPageHeight <= availableHeight && secondPageHeight >= minimumSecondPage;
  });
  if (lastGroupOnFirstPage < 0) return undefined;
  const pageBreak = lastGroupOnFirstPage + 1;
  return [place(measured.slice(0, pageBreak)), place(measured.slice(pageBreak))];
}

interface Candidate {
  optional: boolean;
  relevance: number;
  priority: number;
  oversize: boolean;
  shorten?: () => void;
  drop: () => void;
}

function candidates(doc: PDFKit.PDFDocument, content: ResumeContent): Candidate[] {
  const limit = doc.page.height - 2 * margin;
  const detailCandidates = (details: ResumeDetail[], remove: (index: number) => void, work = false): Candidate[] =>
    details.map((detail, index) => {
      const height = measureLine(doc, detailLine(detail.text, work));
      const shortText = detail.shortText;
      const savesSpace = shortText && shortText !== detail.text && measureLine(doc, detailLine(shortText, work)) < height;
      return {
        ...detail,
        oversize: height > limit,
        shorten: savesSpace ? () => {
          detail.text = shortText;
        } : undefined,
        drop: () => remove(index),
      };
    });
  const result: Candidate[] = [
    ...detailCandidates(content.profile, (index) => content.profile.splice(index, 1)),
    ...detailCandidates(content.expertise, (index) => content.expertise.splice(index, 1)),
  ];
  for (const section of [content.experience, content.education]) {
    for (const [index, entry] of section.entries()) {
      result.push(...detailCandidates(entry.details, (detailIndex) => {
        entry.details.splice(detailIndex, 1);
        if (entry.details.length === 0 && !entry.headerSelection) section.splice(index, 1);
      }, section === content.experience));
      if (entry.headerSelection || entry.details.length === 0) {
        result.push({
          relevance: retainedRelevance(entry),
          priority: entry.headerSelection?.priority ?? 0,
          optional: entry.headerSelection?.optional ?? false,
          oversize: measureLine(doc, entryHeading(entry, pdfStrings[content.language])) > limit,
          drop: () => {
            if (entry.details.length > 0) entry.headerSelection = undefined;
            else section.splice(index, 1);
          },
        });
      }
    }
  }
  return result.sort((first, second) => Number(second.optional) - Number(first.optional)
    || first.relevance - second.relevance || second.priority - first.priority);
}

function fitResume(
  doc: PDFKit.PDFDocument, initial: ResumeContent, contact: Contact, report?: ProgressReporter, expand?: ExpandResume,
): PdfPage[] {
  let content = structuredClone(initial);
  const minimumSecondPage = (doc.page.height - 2 * margin) / 2;
  const measure = (pageLimit: number, minimum = 0) => placeGroups(doc, pageGroups(content, contact), pageLimit, minimum);
  const initiallyHadContent = candidates(doc, content).length > 0;

  const trim = (eligible: (item: Candidate) => boolean, tryLayout: () => PdfPage[] | undefined) => {
    for (;;) {
      const available = candidates(doc, content).filter(eligible);
      const shorter = available.find((item) => item.shorten)?.shorten;
      if (!shorter) break;
      shorter();
      const pages = tryLayout();
      if (pages) return pages;
    }
    for (;;) {
      const available = candidates(doc, content);
      const removable = available.filter(eligible);
      const candidate = removable.find((item) => item.oversize) ?? removable[0];
      if (!candidate || (initiallyHadContent && available.length === 1)) break;
      candidate.drop();
      const pages = tryLayout();
      if (pages) return pages;
    }
  };

  const onePage = measure(1);
  if (onePage) return onePage;
  report?.('The résumé exceeds one page. Trying shorter wording and trimming optional details.');
  const trimmed = trim((item) => item.optional, () => measure(1));
  if (trimmed) return trimmed;

  report?.('The résumé still exceeds one page. Checking a two-page layout.');
  content = structuredClone(initial);
  for (;;) {
    const unrelated = candidates(doc, content).find((item) => item.optional && item.relevance === 0);
    if (!unrelated) break;
    unrelated.drop();
  }
  let pages = measure(2);
  if (!pages) {
    report?.('The résumé exceeds two pages. Shortening or removing lower-priority evidence.');
    pages = trim(() => true, () => measure(2));
  }
  if (pages) {
    if (pages.length === 1 || pages[1].height >= minimumSecondPage) return pages;

    if (expand) {
      let evidenceHeight = pages[0].height + pages[1].height;
      expand(content, (candidate) => {
        const layout = placeGroups(doc, pageGroups(candidate, contact), 2);
        if (!layout || layout.length !== 2) return 'skip';
        const height = layout[0].height + layout[1].height;
        if (height <= evidenceHeight + 0.01) return 'skip';
        content = candidate;
        evidenceHeight = height;
        return layout[1].height >= minimumSecondPage ? 'done' : 'keep';
      });
    }

    const balanced = measure(2, minimumSecondPage)
      ?? trim(() => true, () => measure(2, minimumSecondPage));
    if (balanced) return balanced;
  }
  throw new OutputError('The résumé cannot fit in a readable one- or two-page layout.');
}

export function assertPageCount(planned: number, rendered: number): void {
  if (planned !== rendered || (rendered !== 1 && rendered !== 2)) {
    throw new OutputError('The rendered PDF page count does not match the layout.');
  }
}

export async function renderResumePdf(
  content: ResumeContent, contact?: Contact, report?: ProgressReporter, expand?: ExpandResume,
): Promise<Buffer> {
  report?.('Measuring the résumé layout, starting with one page.');
  const doc = new PDFDocument({ size: 'LETTER', margin, bufferPages: true, lang: content.language,
    info: { Title: pdfStrings[content.language].title } });
  try {
    const pages = fitResume(doc, content, contact, report, expand);
    report?.(`Rendering the ${pages.length}-page PDF.`);
    for (const [index, page] of pages.entries()) {
      if (index > 0) doc.addPage();
      for (const line of page.lines) {
        const options = configure(doc, line);
        if (line.bullet) doc.text('•', margin + bulletIndent, line.top, { lineBreak: false });
        doc.text(line.text, margin + (line.bullet ? bulletTextIndent : 0), line.top, options);
        if (line.sectionRule) {
          const y = doc.y - lineGap / 2;
          doc.save().lineWidth(0.5)
            .moveTo(margin, y).lineTo(doc.page.width - margin, y)
            .stroke(secondaryColor).restore();
        }
        if (doc.y > doc.page.height - margin + 0.1) throw new OutputError('A text block exceeded the printable area.');
      }
    }
    assertPageCount(pages.length, doc.bufferedPageRange().count);
    report?.(`Verified the rendered PDF has ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}. Finalizing the file.`);

    const chunks: Buffer[] = [];
    const finished = new Promise<Buffer>((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.once('end', () => resolve(Buffer.concat(chunks)));
      doc.once('error', reject);
    });
    doc.end();
    return await finished;
  } catch (error) {
    doc.destroy();
    if (error instanceof OutputError) throw error;
    throw new OutputError('Could not render the résumé PDF.');
  }
}
