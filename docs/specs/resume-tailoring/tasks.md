# Résumé tailoring — Tasks

**Status:** Draft

Implementation tasks for an approved design. This file is also the record of the work. When a task is completed, mark it Done, write what was done in Outcome, and record any decision made while doing it in the Decision log.

Each task is one red→green→verify TDD cycle. Mark a task optional only when the feature still meets its requirements without it. Leave Decision log and Outcome empty until the task is done.

## Purpose

Implement the TypeScript CLI, its editable JSON profile with linked career records, one authorized GPT ranking request, and local PDF generation.

## How to use

1. Pick the first task that is pending and whose dependencies are Done.
2. Write the failing test named in the TDD plan, then the smallest implementation that passes it, then run the verify step.
3. Mark the task Done. Fill Outcome and record any new decisions in Decision log.
4. Record the result before starting the next task.

## Status legend

- `[ ]` Pending — work remains
- `[x]` Done — implemented, with Outcome and Decision log filled during execution
- `(optional)` — the feature still meets requirements if this task is skipped

## Task overview

| ID | Title | Traces to | Depends on | Status |
| --- | --- | --- | --- | --- |
| T1 | Establish the TypeScript CLI and test foundation | Design wiring | — | Done |
| T2 | Load and validate editable career profiles | AC-01, AC-02, AC-04, AC-26 | T1 | Done |
| T3 | Build universal skill evidence lookups | AC-03 | T2 | Done |
| T4 | Read command inputs and report posting errors | AC-05, AC-25 | T2 | Done |
| T5 | Implement local ChatGPT authorization | AC-06, AC-27 | T1 | Done |
| T6 | Call Responses once through authorized access | AC-07 | T5 | Done |
| T7 | Project and redact matching input | AC-08 | T2, T3 | Done |
| T8 | Validate relevance ratings and selection plans | AC-28, AC-31 | T6, T7 | Done |
| T9 | Assemble source-backed résumé structure | AC-09, AC-10 | T2, T8 | Done |
| T10 | Select supported skills and experience evidence | AC-11–AC-16 | T3, T9 | Done |
| T11 | Assemble AI and training evidence | AC-17–AC-19 | T9 | Done |
| T12 | Apply chronology after retained-content decisions | AC-32, AC-33 | T10, T11 | Done |
| T13 | Render and constrain the PDF layout | AC-20–AC-23, AC-30 | T12 | Done |
| T14 | Publish successful output and report output errors | AC-24, AC-29 | T13 | Done |
| T15 | Verify the CLI with fictional end-to-end fixtures and live sign-in | Verification constraints | T4, T14 | Done |

## Requirements coverage

| Criterion | Task(s) |
| --- | --- |
| AC-01 — WHEN initial setup is complete | T2 |
| AC-02 — WHEN the owner adds or updates valid career entries | T2 |
| AC-03 — WHEN the owner records a skill used on a project | T3 |
| AC-04 — WHEN a tailoring run leaves profile content out | T2 |
| AC-05 — WHEN the owner starts a run with valid inputs | T4 |
| AC-06 — WHEN a run needs ChatGPT authorization | T5 |
| AC-07 — WHEN the owner has authorized matching | T6 |
| AC-08 — WHEN the system sends the matching request | T7 |
| AC-09 — WHEN a tailoring run produces a résumé | T9 |
| AC-10 — WHEN the system selects or reorders career claims | T9 |
| AC-11 — WHEN a posting asks for an unsupported skill | T10 |
| AC-12 — WHEN the system selects Areas of Expertise entries | T10 |
| AC-13 — WHEN posting terminology accurately describes evidence | T10 |
| AC-14 — WHEN projects and accomplishments are selected | T10 |
| AC-15 — WHEN technology mentions are redundant | T10 |
| AC-16 — WHEN successful AI-assisted language delivery is relevant | T10 |
| AC-17 — WHEN selected AI-assisted work has delivery and verification details | T11 |
| AC-18 — WHEN a posting emphasizes AI | T11 |
| AC-19 — WHEN selected training is in progress | T11 |
| AC-20 — WHEN a profile has contact details and PDF generation runs | T13 |
| AC-21 — WHEN selected content overflows the available layout | T13 |
| AC-22 — WHEN a run saves a résumé | T13 |
| AC-23 — WHEN a run prepares to save the PDF | T13 |
| AC-24 — WHEN a run saves the PDF successfully | T14 |
| AC-25 — WHEN posting input is invalid | T4 |
| AC-26 — WHEN profile input is invalid | T2 |
| AC-27 — WHEN authorization is declined or unavailable | T5 |
| AC-28 — WHEN matching fails or returns an unsupported selection | T8 |
| AC-29 — WHEN output cannot fit or save | T14 |
| AC-30 — WHEN relevant evidence still does not fit one page | T13 |
| AC-31 — WHEN a run evaluates relevance | T8 |
| AC-32 — WHEN retained work and education entries are ordered | T12 |
| AC-33 — WHEN the system chooses chronology direction | T12 |

## Tasks

### T1: Establish the TypeScript CLI and test foundation

- Status: [x] Done
- Traces to: Design wiring and verification strategy
- Depends on: none
- Objective: Create the npm-managed TypeScript project, CLI entry point, Vitest configuration, type-check command, and repository rules that exclude real profiles, PDFs, and local credentials.
- TDD plan:
  - Red: Add a CLI smoke test that invokes the future command with a fixture path and expects a controlled unavailable-feature diagnostic.
  - Green: Add the package scripts, TypeScript configuration, Vitest setup, CLI entry point, test fixture directories, and ignore rules needed for the smoke test.
  - Verify: `npm test && npm run typecheck`
- Decision log: Pin Vitest 4.0.18 after npm's peer resolver failed with the open version range. Limit discovery to project tests. Verify the command through its terminal interface because sandboxed Node child processes fail to spawn reliably.
- Outcome: Added the CLI entry point, TypeScript build, npm lockfile, Vitest setup, fictional posting fixture, and ignore rules. The command test failed before implementation and passed after it. Type checking and build passed.

### T2: Load and validate editable career profiles

- Status: [x] Done
- Traces to: AC-01, AC-02, AC-04, AC-26
- Depends on: T1
- Objective: Define the profile schema, provide a fictional indented JSON example, assemble the initial private profile from the supplied résumés and notes, and load each run into a validated read-only profile snapshot with useful syntax, field, duplicate-ID, and reference diagnostics.
- TDD plan:
  - Red: Add tests for the fictional example, a valid direct edit used by the next run, immutable input bytes, malformed JSON, invalid fields, duplicate IDs, and dangling references.
  - Green: Implement typed profile parsing, schema validation, source-location diagnostics where available, and snapshot creation.
  - Verify: Run `npm test && npm run typecheck` with fictional inputs. Review the initial private profile locally against its source material and validate it with the same schema.
- Decision log: Use Zod for runtime validation and report locations without echoing the supplied values. Keep the private profile in the ignored `.cvoptimizer/` directory with owner-only permissions. When the sources gave no project language, employer, or credentials, record only the facts they supported.
- Outcome: Added and tested the schema, read-only snapshots, references, and fictional profile. Reviewed the supplied résumé and conversation notes, then validated the private profile locally with five roles, six projects, one education entry, and one course. All five tests and type checking passed.

### T3: Build universal skill evidence lookups

- Status: [x] Done
- Traces to: AC-03
- Depends on: T2
- Objective: Build normalized skill-name and alias maps plus reverse evidence maps that find every linked role, project, education, course, training entry, and certification for any profile skill.
- TDD plan:
  - Red: Add tests for case and whitespace normalization, punctuation-preserving names such as `C++`, aliases, independent projects, multiple role links, and one skill linked to work and training.
  - Green: Implement lookup construction from the validated snapshot and expose typed evidence records with their origins.
  - Verify: `npm test && npm run typecheck`
- Decision log: Index explicit skill references on records and their facts. Keep project evidence separate from its parent roles. Match case and runs of whitespace while preserving significant punctuation and ambiguous aliases.
- Outcome: Added the per-profile skill index, mention lookup, and coverage for independent projects, multiple roles, training, certifications, and skills with no linked evidence. All seven tests and type checking passed.

### T4: Read command inputs and report posting errors

- Status: [x] Done
- Traces to: AC-05, AC-25
- Depends on: T2
- Objective: Accept local posting and profile paths through the CLI, read valid inputs once per run, and stop before authorization or matching for missing, unreadable, empty, or whitespace-only postings.
- TDD plan:
  - Red: Add CLI tests for valid fixture paths and for each posting input error, asserting the terminal diagnostic, nonzero result, and absence of an authorization or matcher call.
  - Green: Implement argument parsing, text-file reading, posting validation, and typed command errors.
  - Verify: `npm test && npm run typecheck`
- Decision log: Use `generate <posting.txt>` with an optional `--profile` path. Default to the ignored private profile and preserve the original posting text for matching.
- Outcome: The CLI validates both input files before invoking generation and reports posting and profile errors in the terminal. All ten tests, type checking, and the build passed.

### T5: Implement local ChatGPT authorization

- Status: [x] Done
- Traces to: AC-06, AC-27
- Depends on: T1
- Objective: Implement the local Sign in with ChatGPT adapter that persists a host and registered connection separately from career data, starts browser consent with PKCE, state, and nonce validation, and returns controlled authorization failures.
- TDD plan:
  - Red: Add adapter tests for a missing connection initiating browser authorization, valid callback exchange, declined consent, revoked access, unavailable plan usage, and protected local credential storage boundaries.
  - Green: Implement host-ID persistence, loopback callback handling, OAuth authorization and token exchange, scope checks, connection storage, and authorization error mapping.
  - Verify: `npm test && npm run typecheck`
- Decision log: Use the documented loopback registration flow with the system browser and use `jose` for signed identity verification. Store the installation ID and account connection separately from the career profile in owner-only files. Target ES2024 for the supported Node runtime.
- Outcome: Implemented and tested dynamic client registration, state and PKCE exchange, ID-token verification wiring, scope checks, protected credential storage, and denied or unavailable authorization handling. All 13 tests, type checking, and the build passed. Live sign-in remains part of T15.

### T6: Call Responses once through authorized access

- Status: [x] Done
- Traces to: AC-07
- Depends on: T5
- Objective: Provide an authorized Responses client that discovers eligible models, uses the current OAuth access token, streams exactly one request with `store: false`, and accepts output only after completion.
- TDD plan:
  - Red: Add provider-event tests for model discovery, one API invocation, `response.completed`, interrupted streams, failed streams, and the absence of automatic retry.
  - Green: Implement the model discovery and streaming client adapter with token refresh handling and one-call enforcement.
  - Verify: `npm test && npm run typecheck`
- Decision log: Discover the first visible GPT model on the authorized account. Parse the streamed events with `eventsource-parser` and make one inference request per generation. Serialize refreshes for the local connection and replace rotated credentials together.
- Outcome: Added and tested the authorized Responses adapter, completion gating, plan-limit errors, and renewal of expired access tokens. All 19 tests and type checking passed.

### T7: Project and redact matching input

- Status: [x] Done
- Traces to: AC-08
- Depends on: T2, T3
- Objective: Produce the complete matching profile projection and skill hints from the validated snapshot while excluding local-only contact fields and rejecting outgoing narrative text that still contains known private values.
- TDD plan:
  - Red: Add request-capture tests showing the verbatim posting and all eligible profile records are included while contact fields and embedded known private values are excluded or rejected.
  - Green: Implement the projection, local-only field exclusion, private-value redaction checks, and sanitized diagnostics.
  - Verify: `npm test && npm run typecheck`
- Decision log: Build matching inputs from an explicit career-field allowlist. Remove known contact values from narrative text and stop with a diagnostic if a private value would require changing a stable ID.
- Outcome: Added redacted matching payloads and skill hints. Tests preserve the full posting and career records, verify common contact-value variations are scrubbed, and verify stable references are protected. All 21 tests and type checking passed.

### T8: Validate relevance ratings and selection plans

- Status: [x] Done
- Traces to: AC-28, AC-31
- Depends on: T6, T7
- Objective: Send one reusable-rubric prompt, require a complete 0–3 rating for every rankable profile record, and validate a source-supported selection plan before local content assembly.
- TDD plan:
  - Red: Add matcher tests for one request containing the rubric, complete ratings including omitted records, missing or duplicate ratings, invalid levels, fabricated source IDs, malformed output, and failed provider streams.
  - Green: Implement the structured prompt, response schema, rating completeness checks, source and alias validation, and matching failure mapping.
  - Verify: `npm test && npm run typecheck`
- Decision log: Ask for ratings and selections together as a closed JSON object. Use stable record and fact IDs, validate quoted posting evidence, and resolve each cited career fact through its source record or links.
- Outcome: The matcher sends the 0–3 rubric once and validates complete ratings and the proposed selection. Tests reject malformed output, incomplete and invalid ratings, invented facts, and unapproved aliases. All 28 tests and type checking passed.

### T9: Assemble source-backed résumé structure

- Status: [x] Done
- Traces to: AC-09, AC-10
- Depends on: T2, T8
- Objective: Assemble locally sourced content for Profile, Areas of Expertise, Professional Experience, and Education while retaining provenance for every visible claim and only permitting approved short forms and aliases.
- TDD plan:
  - Red: Add content-assembly tests for all four required sections, source references on each visible claim, rejected fabricated wording, and reordered supported facts.
  - Green: Implement selection-plan resolution, reviewed statement and short-form handling, section grouping, and source provenance preservation.
  - Verify: `npm test && npm run typecheck`
- Decision log: Assemble the four sections from profile text, approved aliases, and locally generated headers. For a selected project with a role link, use the selected role or the first recorded link and keep the project's source ID on its details.
- Outcome: Implemented local section assembly, grouping, short forms, and source references. All 30 tests and type checking passed.

### T10: Select supported skills and experience evidence

- Status: [x] Done
- Traces to: AC-11, AC-12, AC-13, AC-14, AC-15, AC-16
- Depends on: T3, T9
- Objective: Apply the validated ratings to select strong and job-relevant skills, use supported posting terminology, choose relevant projects and accomplishments, suppress redundant technology-only mentions, and treat successful AI-assisted language delivery as qualifying evidence.
- TDD plan:
  - Red: Add fictional-posting tests for omitted unsupported skills, relevant skills outranking unrelated strengths, aliases, two postings selecting different projects under one role, duplicate technology suppression, and a successfully delivered AI-assisted language project.
  - Green: Implement evidence eligibility, expertise selection, terminology resolution, relevance-based project grouping, and redundancy suppression.
  - Verify: `npm test && npm run typecheck`
- Decision log: Rank expertise by the validated skill rating and require work evidence or a profile-backed skill statement. Resolve approved posting aliases locally and treat lists of technologies separately from distinct accomplishments.
- Outcome: Tested unsupported skills, approved aliases, project relevance, redundant technology mentions, and language expertise from AI-assisted delivery. All 32 tests and type checking passed.

### T11: Assemble AI and training evidence

- Status: [x] Done
- Traces to: AC-17, AC-18, AC-19
- Depends on: T9
- Objective: Render selected AI-assisted project delivery and verification facts together, distinguish AI-assisted development from AI feature delivery and AI-related training, and preserve an in-progress training status.
- TDD plan:
  - Red: Add tests for selected AI-assisted projects with delivery and verification evidence, AI-focused postings containing three distinct evidence types, and an in-progress course.
  - Green: Implement source-specific composition and status formatting for AI and training content.
  - Verify: `npm test && npm run typecheck`
- Decision log: Keep delivery and verification in one source-backed text block when the selected AI-assisted project records both. Preserve the pair in the reviewed shorter form and attach in-progress status to the training heading.
- Outcome: Tested how the résumé presents AI-assisted development, shipping an AI feature, project verification, and an in-progress course. All 34 tests and type checking passed.

### T12: Apply chronology after retained-content decisions

- Status: [x] Done
- Traces to: AC-32, AC-33
- Depends on: T10, T11
- Objective: Sort Professional Experience and Education in the same date direction based only on retained evidence in the oldest and newest dated work extremes, recalculating after content changes.
- TDD plan:
  - Red: Add chronology tests for both directions, equal relevance, one or no dated work entries, ongoing work, partial dates, equal dates, undated entries, grouped extreme dates, and a layout cut that changes the direction.
  - Green: Implement date normalization, retained-work relevance calculation, shared direction selection, stable tie behavior, and chronology recomputation.
  - Verify: `npm test && npm run typecheck`
- Decision log: Ignore a role rating and its header priority when the supporting evidence was cut. Use the strongest retained entry at a shared extreme date and preserve profile order as the last tie-breaker.
- Outcome: Added shared date ordering and tested both directions, ties, partial dates, ongoing work, and direction changes after exclusions. All 38 tests and type checking passed.

### T13: Render and constrain the PDF layout

- Status: [x] Done
- Traces to: AC-20, AC-21, AC-22, AC-23, AC-30
- Depends on: T12
- Objective: Render sourced content and local contact details as selectable-text PDFKit output, measure it before rendering, preserve all four headings, shorten or remove lower-priority content, and use a second page only when retained evidence still needs it.
- TDD plan:
  - Red: Add PDF fixture tests for local-only contacts, all headings, extractable text, one-page success, lower-priority shortening and removal, two-page fallback, page-count mismatch, clipping or overflow detection, and content that still cannot fit within two pages.
  - Green: Implement the single-column template, block measurement, priority-based fitting loop, chronology recalculation after cuts, buffered-page validation, and selectable-text rendering.
  - Verify: `npm test && npm run typecheck`
- Decision log: Use fixed Helvetica styles and measured, indivisible text groups on US Letter. Try reviewed short forms before removing optional details. Use the same text styling on page two and re-evaluate chronology as content changes.
- Outcome: Added PDFKit layout, local contacts, fit and page-count checks, and tests for selectable text, margins, line spacing, trimming, and page fallback. Visually reviewed fictional one- and two-page renders. All 42 tests and type checking passed.

### T14: Publish successful output and report output errors

- Status: [x] Done
- Traces to: AC-24, AC-29
- Depends on: T13
- Objective: Save completed PDFs atomically to a fresh path, print that path only after successful publication, and remove failed temporary output.
- TDD plan:
  - Red: Add command tests for successful path reporting, stream failure, final write failure, rename failure, and output-layout failure. Assert that error cases leave no partial final résumé and print no success path.
  - Green: Wait for finalized PDF bytes, write them to a temporary file in the destination directory, publish to a fresh path, and handle cleanup, terminal reporting, and output errors.
  - Verify: `npm test && npm run typecheck`
- Decision log: Publish each finalized PDF from a temporary file within a fresh owner-only output directory. Wire generation into the CLI and print the absolute saved path after publication.
- Outcome: Verified isolated successful output, cleanup after injected write and rename failures, no publication after renderer failure, and terminal error reporting. All 47 tests, type checking, and the build passed.

### T15: Verify the CLI with fictional end-to-end fixtures and live sign-in

- Status: [x] Done
- Traces to: Verification constraints
- Depends on: T4, T14
- Objective: Verify the complete CLI with fictional fixtures and confirm browser sign-in and one completed authorized model call with the owner's eligible account.
- TDD plan:
  - Red: Add an end-to-end fixture test that fails until a fictional profile, posting, mocked authorization path, and generated PDF assertions are wired through the command.
  - Green: Add the fictional fixtures, mocked full-run test, and a live-verification procedure using the same fictional inputs and local PDF output.
  - Verify: Run `npm test && npm run typecheck`. Run the live procedure with fictional inputs, complete browser sign-in, and confirm that one model request completes and the CLI prints the readable PDF's path. Keep the output local.
- Decision log: Keep live verification on the committed fictional profile and posting. The first live run exposed a browser callback connection that delayed CLI shutdown. Flush the browser reply before closing the listener and its remaining connections. Ask the matcher to populate Profile and Areas of Expertise when supporting evidence is available.
- Outcome: Verified browser consent and the first authorized inference with fictional inputs. Reproduced and tested callback shutdown with an additional real loopback connection. The live rerun exited successfully with a one-page PDF containing selectable text, fictional contact details, and all four populated sections. The automated full CLI test verified one inference request and a redacted payload. All 49 tests, type checking, and the build passed.

## Open items

- None.
