# PDFKit and pdfmake benchmark for CVOptimizer

December 1, 2026

**Keep PDFKit for CVOptimizer.** It was 17–37 ms faster to start and deliver a PDF on the two fixtures that fit without cuts. When optional content had to be trimmed to one page, PDFKit took 31 ms per warm render versus 106 ms for the pdfmake prototype. Both renderers passed the same checks and incur zero per-document library fees.

## Test design

The benchmark ran the production PDFKit 0.21.0 renderer and a pdfmake 0.3.15 prototype on Node.js 22.18.0, Linux under WSL2, and an AMD Ryzen 9 3900X. pdfmake uses PDFKit 0.21.0 internally. Both rendered the same fictional résumé content on US Letter with 48-point margins, Helvetica, 10.5-point body text, and similar spacing. The prototype used pdfmake's page layout to keep headings with their first content block. It checked the page count after each removal and finalized only the accepted document. [Benchmark code](./benchmark.mjs) · [Locked dependencies](./package-lock.json) · [pdfmake page layout docs](https://pdfmake.github.io/docs/0.3/document-definition-object/page/)

The measured interval ended when the PDF bytes were ready. It excluded sign-in, the GPT request, saving to disk, and PDF.js verification. Fresh-process timing includes Node startup and the common application imports. Warm timing uses 12 warm-ups and 60 measured renders per case in a single process. Fresh-process results use 15 runs per case and alternate renderer order. Peak RSS is the maximum memory used by the warm process, including its runtime and warm-ups. CPU time is the average combined user and system time per warm render.

## Speed and resource use

Each pair lists PDFKit first and pdfmake second. Times are milliseconds.

| Fixture | Fresh process median | Warm median | Warm p95 | CPU per warm PDF | Peak RAM (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| English, one page | 217.3 / 254.6 | 3.7 / 5.2 | 5.1 / 7.8 | 5.9 / 8.7 | 91.5 / 112.6 |
| Spanish, two pages | 269.5 / 286.6 | 20.8 / 19.8 | 23.2 / 24.9 | 23.5 / 24.9 | 111.3 / 145.5 |
| Trim to one page | 265.2 / 447.9 | 31.1 / 106.2 | 33.1 / 115.1 | 35.5 / 147.6 | 142.8 / 234.7 |
| Trim to two pages | 492.5 / 1241.0 | 203.7 / 797.8 | 216.3 / 843.6 | 221.5 / 1119.8 | 167.6 / 631.6 |

The two-page Spanish résumé was about 1 ms faster warm with pdfmake. PDFKit took less CPU time and reached a lower peak memory footprint in every case. Its PDFs were 24% to 45% smaller. The largest differences occurred when content needed repeated cuts. PDFKit measures candidates before drawing the accepted layout. The pdfmake prototype draws each candidate into buffered pages to get a page count, so its results depend on that retry strategy. [Measurements](./results/results.json)

## Output quality

| Fixture | Pages per renderer | Work bullets retained per renderer |
| --- | ---: | ---: |
| English, short résumé | 1 | 8 of 8 |
| Spanish, two pages required | 2 | 34 of 34 |
| English, optional details trimmed | 1 | 13 of 24, including all 12 core bullets |
| Spanish, initial content exceeds two pages | 2 | 35 of 65 |

PDF.js checked all eight PDFs for selectable text, US Letter dimensions, text within margin tolerances, headings with their first content, and complete retained bullets in order. The prototype uses one work role and one education entry and tests whole-bullet removal. The results cover those fixtures. A migration would also need to reproduce chronology across roles, reviewed shorter wording, and the existing page-balancing rules. [PDFKit Spanish sample](./results/spanish-two-pdfkit.pdf) · [pdfmake Spanish sample](./results/spanish-two-pdfmake.pdf)

## Cost and maintenance

| Measure | PDFKit | pdfmake |
| --- | ---: | ---: |
| Library license | MIT | MIT |
| Per-document library fees | $0 | $0 |
| Standalone npm packages installed, including dependencies | 12 | 16 |
| Standalone installation size | 10.32 MiB | 22.09 MiB |

Installation sizes are apparent bytes from separate npm installs. The pdfmake total includes PDFKit. Both render locally and the renderer choice leaves the GPT request count and token usage unchanged. CPU time, memory, storage, and migration effort are the relevant costs here. The benchmark measured resource use directly without assuming a hosting rate or usage volume. [Locked dependencies](./package-lock.json)

## Reproduce the benchmark

Run from the repository root with the project's npm dependencies installed.

```bash
npm ci --prefix benchmarks/pdf-renderers
npm run build
node benchmarks/pdf-renderers/benchmark.mjs
```

The harness writes JSON measurements and eight fictional PDFs under the benchmark's results directory. [Measurements](./results/results.json)
