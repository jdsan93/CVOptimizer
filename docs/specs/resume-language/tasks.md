# Résumé language from the job posting — Tasks

**Status:** Draft

Implementation tasks for an approved design. This file is also the record of the work. When a task is completed, mark it Done, write what was done in Outcome, and record any decision made while doing it in the Decision log.

Each task is one red→green→verify TDD cycle. Mark a task optional only when the feature still meets its requirements without it. Leave Decision log and Outcome empty until the task is done.

## Purpose

Add automatic English and Spanish PDF selection to the existing one-request matching flow, preserve source-backed localized wording through assembly, and fit the localized result within the established two-page PDF limit.

## How to use

1. Pick the first task that is not Done and whose dependencies are Done.
2. Write the failing test named in the TDD plan, then the smallest implementation that passes it, then run the verify step.
3. Mark the task Done. Fill Outcome and Decision log (leave Decision log empty if no new choice was required).
4. Do not start the next task until this one is recorded.

## Status legend

- `[ ]` Pending — not started
- `[x]` Done — implemented, with Outcome and Decision log filled during execution
- `(optional)` — the feature still meets requirements if this task is skipped

## Task overview

| ID | Title | Traces to | Depends on | Status |
| --- | --- | --- | --- | --- |
| T1 | Validate language assessment and source-keyed wording | AC-01, AC-02, AC-03 | — | Done |
| T2 | Assemble localized, source-backed résumé content | AC-05, AC-06 | T1 | Done |
| T3 | Render and fit localized PDF content | AC-04, AC-05, AC-07, AC-08 | T2 | Done |
| T4 | Preserve localized output failure behavior through generation | AC-09 | T3 | Done |

## Requirements coverage

Every acceptance criterion from `requirements.md` appears exactly once in the left column.

| Criterion | Task(s) |
| --- | --- |
| AC-01 WHEN the owner runs tailoring for a valid posting that explicitly asks applicants to submit a CV in English THE SYSTEM SHALL use English for the PDF regardless of the language of the posting. | T1 |
| AC-02 WHEN the owner runs tailoring for a valid posting whose substantive text is entirely in Spanish and that contains no explicit request for an English CV THE SYSTEM SHALL use Spanish for the PDF. | T1 |
| AC-03 WHEN the owner runs tailoring for a valid posting and neither AC-01 nor AC-02 applies THE SYSTEM SHALL use English for the PDF. | T1 |
| AC-04 WHEN a tailoring run generates a résumé PDF THE SYSTEM SHALL render its four section headings in the selected language. | T3 |
| AC-05 WHEN a tailoring run generates a résumé PDF THE SYSTEM SHALL render résumé prose and labels in the selected language, including any shorter wording used to fit the layout and any date or status labels expressed in words. | T2, T3 |
| AC-06 WHEN the résumé includes translated career information THE SYSTEM SHALL preserve the meaning of the source information, including dates, qualifications, and the scope of the owner’s work. | T2 |
| AC-07 WHEN a tailoring run checks whether the résumé fits on one or two pages THE SYSTEM SHALL base the fit decision on the text as it will appear in the selected language, accounting for how it wraps in the PDF layout. | T3 |
| AC-08 WHEN the content in the selected language exceeds the space available on one page or in the two-page fallback THE SYSTEM SHALL first shorten or remove lower-priority content while preserving the selected language, the four sections, and the meaning of retained claims. | T3 |
| AC-09 WHEN the content in the selected language still cannot fit readably within two pages after AC-08 THE SYSTEM SHALL report the output failure in the terminal without saving an over-limit PDF. | T4 |

## Tasks

### T1: Validate language assessment and source-keyed wording

- Status: [x] Done
- Traces to: AC-01, AC-02, AC-03
- Depends on: none
- Objective: Extend the single matcher response with validated posting-language signals, a locally derived `en` or `es` result, and source-keyed localized wording. Preserve the existing relevance, evidence, alias, privacy, and one-request checks.
- TDD plan:
  - Red: Add matcher tests that accept a Spanish assessment with an incidental English job title or English-proficiency requirement, select English for an exact request for an English CV, default to English for mixed or unclear signals, and reject a cited excerpt absent from the posting, mismatched declared language, duplicate wording key, unsupported field, unknown source, or invalid skill label.
  - Green: Extend the matcher prompt, closed Zod response schema, and plan validation to return language signals and wording rows. Include default skill labels from the redacted catalog with the matching hints. Derive the language locally, verify the English CV excerpt against the posting, and verify wording references against the redacted profile snapshot and selected aliases.
  - Verify: `npm test -- matcher.test.ts matching-input.test.ts && npm run typecheck`
- Decision log:
- Outcome: The matcher derives the language locally, validates wording references against the redacted profile, and keeps the one-request contract. Matcher and matching-input checks passed (20 tests), and TypeScript checks passed.

### T2: Assemble localized, source-backed résumé content

- Status: [x] Done
- Traces to: AC-05, AC-06
- Depends on: T1
- Objective: Apply validated localized text to the exact selected source fields while retaining source IDs, relevance, aliases, grouping, duplicate suppression, chronology data, and the paired delivery and verification evidence for AI-assisted projects.
- TDD plan:
  - Red: Add résumé-content tests for Spanish fact text, a localized approved skill label, a localized parent role or project title, status metadata, and short variants. Verify that localized AI delivery and verification text remains paired with the original source IDs. Add a rejection test for wording missing from an assembled visible field.
  - Green: Carry the selected language from the match plan into the assembled content. Resolve each rendered fact, short fact, title, and skill label through the validated mapping while preserving official organization, institution, credential, and technical names as specified in the design.
  - Verify: `npm test -- resume-content.test.ts matcher.test.ts && npm run typecheck`
- Decision log: Keep the original-source assembly path for callers that supply a selection without localized wording. The CLI always supplies a validated localized plan.
- Outcome: Assembled localized facts, titles, labels, and reviewed short variants by source reference. Verified that the AI delivery and verification text retains both source IDs and that missing wording stops assembly. Assembly and matcher checks passed (25 tests), and TypeScript checks passed.

### T3: Render and fit localized PDF content

- Status: [x] Done
- Traces to: AC-04, AC-05, AC-07, AC-08
- Depends on: T2
- Objective: Render local Spanish or English headings and date and status labels, then measure and paginate the same localized text that will be drawn. Preserve the current one-page preference, two-page limit, trimming order, and chronology recalculation.
- TDD plan:
  - Red: Add PDF tests that extract the four Spanish headings, `en curso`, and `Actualidad` and confirm the existing English labels. Compare English and longer Spanish fixtures where localized wrapping changes the fitting result and optional or lower-priority content is shortened or removed before a second page.
  - Green: Add local `en` and `es` PDF strings, pass the content language through page-group construction, and apply measurement, shortening, cuts, chronology recalculation, rendering, and page-count assertion to localized groups.
  - Verify: `npm test -- resume-pdf.test.ts resume-content.test.ts && npm run typecheck`
- Decision log: Set the PDF document language to the same locale as its visible text for readers that use PDF metadata.
- Outcome: English and Spanish headings, open date labels, and status labels are measured and rendered in the selected language. Verified an English fixture on one page and its longer Spanish counterpart on two pages, with optional wording shortened or removed where needed. PDF and assembly checks passed (14 tests), and TypeScript checks passed.

### T4: Preserve localized output failure behavior through generation

- Status: [x] Done
- Traces to: AC-09
- Depends on: T3
- Objective: Wire the localized match plan through `generateResume` and verify that an over-limit localized render stops before publication or the successful CLI output path.
- TDD plan:
  - Red: Add a generation test that supplies localized content that remains too long after cuts and asserts that publication is skipped. Verify that the CLI reports the output error and prints no saved path. Add a successful Spanish-flow fixture that asserts one Responses call, local-only contact handling, and a published path.
  - Green: Update generation boundaries and mocks for the enriched match plan and localized `ResumeContent`, retaining the existing error propagation and publisher behavior.
  - Verify: `npm test -- generate.test.ts cli.test.ts cli-e2e.test.ts && npm test && npm run typecheck && npm run build`. Run `node dist/cli.js generate <fictional-spanish-posting> --profile tests/fixtures/career-profile.example.json` with a fictional Spanish posting that uses an English job title and requires advanced English. Verify one completed matching request and review the generated PDF’s language, factual fidelity, readability, and page count.
- Decision log:
- Outcome: Verified English and Spanish CLI runs with mocked provider calls and a localized overflow that reports an output error without publishing. The live run succeeded with the existing ChatGPT sign-in after allowing network access to the authentication host. It produced a one-page fictional Spanish PDF with selectable text, Spanish language metadata, and the expected facts and page margins. All 65 tests, TypeScript checks, and the build passed.
