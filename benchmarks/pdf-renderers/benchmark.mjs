import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, openSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { cpus, platform, release, tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const contact = { name: 'Morgan Example', email: 'morgan@example.test' };
const headings = {
  en: ['Profile', 'Areas of Expertise', 'Professional Experience', 'Education'],
  es: ['Perfil', 'Áreas de especialización', 'Experiencia profesional', 'Educación'],
};
const example = {
  en: 'Improved accessibility in a customer portal and verified keyboard navigation with automated and manual checks.',
  es: 'Mejoré la accesibilidad de un portal de clientes y verifiqué la navegación con teclado mediante pruebas automatizadas y manuales.',
};
const detail = (text, priority = 0, optional = false) => ({
  text, priority, optional, relevance: optional ? 0 : 3, sourceIds: [text],
});

function fixture(language, total, optional = 0) {
  return {
    language,
    profile: [detail(example[language])],
    expertise: [detail('TypeScript'), detail('Node.js'), detail('Vitest')],
    experience: [{
      sourceId: 'role',
      heading: language === 'en' ? 'Software Engineer' : 'Ingeniería de software',
      affiliation: 'Example Studio',
      startDate: '2021-01',
      endDate: '2024-04',
      details: Array.from({ length: total }, (_, n) => {
        const isOptional = n >= total - optional;
        const marker = isOptional ? 'Optional' : 'Evidence';
        return detail(`${marker} ${String(n + 1).padStart(2, '0')}. ${example[language]}`, n, isOptional);
      }),
    }],
    education: [{
      sourceId: 'degree',
      heading: language === 'en' ? 'Information Systems' : 'Sistemas de información',
      affiliation: 'Example University',
      endDate: '2020-05',
      headerSelection: { relevance: 3, priority: 0, optional: false },
      details: [],
    }],
  };
}

const cases = {
  'english-one': { content: fixture('en', 8), pages: 1 },
  'spanish-two': { content: fixture('es', 34), pages: 2 },
  'trim-to-one': { content: fixture('en', 24, 12), pages: 1 },
  'over-two': { content: fixture('es', 65), pages: 2 },
};

async function createRenderer(engine) {
  if (engine === 'pdfkit') {
    const { renderResumePdf } = await import('../../dist/resume-pdf.js');
    return async (content) => {
      let overflow = false;
      const pdf = await renderResumePdf(content, contact, (message) => {
        if (message.includes('exceeds one page')) overflow = true;
      });
      return { pdf, overflow };
    };
  }
  assert.equal(engine, 'pdfmake');
  // Load the shared application modules in both processes for the startup measurement.
  await import('../../dist/resume-content.js');
  await import('../../dist/chronology.js');
  const { default: pdfmake } = await import('pdfmake');
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy((name) => name === 'Helvetica' || name === 'Helvetica-Bold');
  pdfmake.addFonts({ Helvetica: { normal: 'Helvetica', bold: 'Helvetica-Bold' } });
  const body = (text, extra = {}) => ({
    text, alignment: 'justify', margin: [0, 3, 0, 0], ...extra,
  });
  const title = (text, fontSize, top) => ({
    text, fontSize, bold: true, color: '#18364C', margin: [0, top, 0, 0],
  });
  const group = (stack) => ({ stack, unbreakable: true });
  const block = (entry, bullets) => {
    const dates = [entry.startDate, entry.endDate].filter(Boolean).join(' – ');
    const [first, ...rest] = entry.details.map(({ text }) => body(
      bullets ? `•  ${text}` : text, bullets ? { margin: [18, 3, 0, 0] } : {},
    ));
    return [[
      title(entry.heading, 10.5, 7),
      body([entry.affiliation, dates].filter(Boolean).join('  |  '), {
        fontSize: 9.5, margin: [0, 1, 0, 0], color: '#425266',
      }),
      ...(first ? [first] : []),
    ], ...rest.map((line) => [line])];
  };
  function section(name, [first, ...rest]) {
    const rule = { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 516, y2: 0, lineWidth: 0.5, lineColor: '#425266' }] };
    return [group([title(name, 12, 11), rule, ...(first ?? [])]), ...rest.map(group)];
  }
  async function trial(content, experience) {
    const names = headings[content.language];
    const document = pdfmake.createPdf({
      pageSize: 'LETTER',
      pageMargins: [48, 48, 48, 48],
      defaultStyle: { font: 'Helvetica', fontSize: 10.5, lineHeight: 1.45, color: '#182333' },
      content: [
        group([title(contact.name, 21, 0), body(contact.email, { fontSize: 9.5, margin: [0, 2, 0, 0] })]),
        ...section(names[0], content.profile.map(({ text }) => [body(text)])),
        ...section(names[1], [[body(content.expertise.map(({ text }) => text).join('  •  '))]]),
        ...section(names[2], block({ ...content.experience[0], details: experience }, true)),
        ...section(names[3], block(content.education[0], false)),
      ],
    }, { bufferPages: true });
    const stream = await document.getStream();
    return { document, stream, pages: stream.bufferedPageRange().count };
  }
  return async (content) => {
    const original = content.experience[0].details;
    let evidence = original.slice();
    let result = await trial(content, evidence);
    const overflow = result.pages > 1;
    const replace = async () => {
      result.stream.destroy();
      result = await trial(content, evidence);
    };
    const optional = original.filter((item) => item.optional).reverse();
    for (const item of optional) {
      if (result.pages === 1) break;
      evidence = evidence.filter((candidate) => candidate !== item);
      await replace();
    }
    if (result.pages > 1 && optional.length) {
      evidence = original.filter((item) => !item.optional || item.relevance > 0);
      await replace();
    }
    while (result.pages > 2 && evidence.length > 1) {
      evidence.pop();
      await replace();
    }
    assert.ok(result.pages === 1 || result.pages === 2);
    return { pdf: await result.document.getBuffer(), overflow };
  };
}

const percentile = (data, q) => {
  const sorted = data.toSorted((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * q) - 1].toFixed(2));
};
const summarize = (data) => ({ p50: percentile(data, 0.5), p95: percentile(data, 0.95) });
const engines = ['pdfkit', 'pdfmake'];
const [mode, engine, scenario, output] = process.argv.slice(2);

if (mode === 'cold') {
  const render = await createRenderer(engine);
  await render(cases[scenario].content);
} else if (mode === 'warm') {
  const render = await createRenderer(engine);
  const { content } = cases[scenario];
  for (let i = 0; i < 12; i++) await render(content);
  const times = [];
  const cpuStart = process.cpuUsage();
  for (let i = 0; i < 60; i++) {
    const start = performance.now();
    await render(content);
    times.push(performance.now() - start);
  }
  const cpu = process.cpuUsage(cpuStart);
  console.log(JSON.stringify({
    warmMs: summarize(times),
    cpuMsPerPdf: Number(((cpu.user + cpu.system) / 60_000).toFixed(2)),
    peakRssMiB: Number((process.resourceUsage().maxRSS / 1024).toFixed(1)),
  }));
} else if (mode === 'verify') {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { content, pages: expectedPages } = cases[scenario];
  const render = await createRenderer(engine);
  const { pdf, overflow } = await render(content);
  await mkdir(output, { recursive: true });
  await writeFile(`${output}/${scenario}-${engine}.pdf`, pdf);
  const document = await getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  const lines = [];
  const lowestBaselines = [];
  const pageTexts = [];
  let outside = 0;
  for (let index = 1; index <= document.numPages; index++) {
    const page = await document.getPage(index);
    assert.deepEqual(page.view, [0, 0, 612, 792]);
    const { items } = await page.getTextContent();
    const printable = items.filter((item) => item.str?.trim());
    lowestBaselines.push(Math.round(Math.min(...printable.map((item) => item.transform[5]))));
    pageTexts.push(printable.map((item) => item.str).join(' ').replace(/\s+/g, ' '));
    for (const item of printable) {
      const [, , , , x, y] = item.transform;
      if (x < 47 || x + item.width > 565 || y < 47 || y + item.height > 751) outside++;
      lines.push(item.str);
    }
  }
  const text = lines.join(' ').replace(/\s+/g, ' ');
  const details = [...text.matchAll(/(?:Evidence|Optional) \d\d\./g)].map(([marker]) => marker);
  const kept = new Set(details);
  const required = headings[content.language].every((label) => text.includes(label))
    && text.includes(contact.name) && text.includes(contact.email)
    && text.includes(content.experience[0].heading) && text.includes(content.education[0].heading)
    && text.includes(example[content.language]);
  const evidenceNumbers = details.map((label) => Number(label.slice(-3, -1)));
  const evidenceInOrder = evidenceNumbers.every((number, i) => i === 0 || number > evidenceNumbers[i - 1]);
  const core = content.experience[0].details.filter((item) => !item.optional);
  const missingCore = core.filter((item) => !kept.has(item.text.split('. ')[0] + '.')).length;
  const completeEvidence = content.experience[0].details.every(({ text: evidence }) => {
    const marker = evidence.split('. ')[0] + '.';
    return !kept.has(marker) || pageTexts.some((page) => page.includes(evidence));
  });
  const headingsWithContent = headings[content.language].every((heading, index) => {
    const firstContent = [example[content.language], 'TypeScript',
      content.experience[0].heading, content.education[0].heading][index];
    return pageTexts.some((page) => page.includes(heading) && page.includes(firstContent));
  });
  const pages = document.numPages;
  await document.destroy();
  console.log(JSON.stringify({
    pages, expectedPages, overflow, bytes: pdf.length, required, outside, completeEvidence, headingsWithContent,
    evidenceInOrder, missingCore, core: core.length, retained: details.length, lowestBaselines,
  }));
} else {
  const outputDir = process.env.PDF_BENCHMARK_OUTPUT ?? fileURLToPath(new URL('./results', import.meta.url));
  const scenarios = process.argv.slice(2);
  if (scenarios.length === 0) scenarios.push(...Object.keys(cases));
  for (const name of scenarios) assert.ok(Object.hasOwn(cases, name), `Unknown fixture: ${name}`);
  const scratch = await mkdtemp(join(tmpdir(), 'cvoptimizer-render-'));
  const capture = join(scratch, 'stdout');
  const launch = (...args) => {
    const stdout = openSync(capture, 'w');
    const start = performance.now();
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], {
      stdio: ['ignore', stdout, 'inherit'],
    });
    const elapsed = performance.now() - start;
    closeSync(stdout);
    if (child.error || child.status !== 0) throw child.error ?? new Error('Benchmark child failed.');
    const output = readFileSync(capture, 'utf8').trim();
    return { elapsed, data: output ? JSON.parse(output) : undefined };
  };
  try {
    const results = [];
    for (const name of scenarios) {
      const cold = { pdfkit: [], pdfmake: [] };
      for (let i = 0; i < 15; i++) {
        for (const lib of i % 2 === 0 ? engines : engines.toReversed()) {
          cold[lib].push(launch('cold', lib, name).elapsed);
        }
      }
      for (const lib of engines) {
        const { data: warm } = launch('warm', lib, name);
        const { data: quality } = launch('verify', lib, name, outputDir);
        assert.equal(quality.pages, quality.expectedPages);
        assert.equal(quality.overflow, name !== 'english-one');
        assert.equal(quality.outside, 0);
        assert.ok(quality.required && quality.completeEvidence && quality.headingsWithContent && quality.evidenceInOrder);
        if (name !== 'over-two') assert.equal(quality.missingCore, 0);
        else assert.ok(quality.missingCore > 0);
        const row = { scenario: name, engine: lib, coldMs: summarize(cold[lib]), ...warm, quality };
        results.push(row);
        console.log(JSON.stringify(row));
      }
    }
    await writeFile(`${outputDir}/results.json`, JSON.stringify({
      node: process.version, os: `${platform()} ${release()}`, cpu: cpus()[0].model,
      coldRuns: 15, warmups: 12, warmRuns: 60, results,
    }, null, 2) + '\n');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
