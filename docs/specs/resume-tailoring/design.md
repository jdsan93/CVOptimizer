# Résumé tailoring — Design

## Overview

CVOptimizer is a TypeScript CLI on Node.js. One editable JSON file holds the career profile. Stable IDs link skills to the roles, projects, and training that provide evidence. The CLI makes one signed-in GPT request to select and prioritize content. Local TypeScript prepares the request, validates and assembles the selected facts, and uses PDFKit to lay out and save a selectable one- or two-page résumé.

## Architecture

### Profile and skill lookup

Initial setup creates the profile through a one-time review of supplied material. The profile is indented UTF-8 JSON with descriptive keys. A fictional example documents how to add a role, an independent project, a skill, or training and link existing entries. Keep the example in version control and the real profile, PDFs, and credentials outside it. Each run reads the profile into a fresh, read-only snapshot. Validation covers JSON syntax, field types, unique IDs, and references to the correct record type. Report invalid edit locations using JSON property paths or syntax positions.

Build two in-memory maps from that snapshot for **every skill in the career profile**. One maps normalized skill names and any aliases to skill IDs. The other maps each skill ID to all linked roles, projects, education, training, and certifications. A project match also resolves to its parent roles, while preserving the project as the source. Education and training links preserve what the record says the owner learned or practiced. Adding evidence for an existing skill means adding its ID to the record in the JSON. Adding a new skill uses the same catalog entry and reference structure. The maps are rebuilt on every run, so edits take effect automatically.

Normalize case and whitespace for all skill names and aliases. Use token boundaries, preserving meaningful punctuation in skill names such as `C++`. Ambiguous aliases can point to multiple candidates for the model to resolve from the posting and the surrounding evidence. The lookup records the origin of each match and provides hints to the model. Skills described indirectly in the posting remain available through the full profile.

### Matching and claim validation

The CLI calls the matcher directly with the posting, profile snapshot, skill lookup maps, and the authorized Responses client. The matcher prepares the request, sends it once, and validates the result. It returns a selection plan for local assembly. The PDF renderer receives the assembled content and local contact details through a separate contract.

Build the model payload with an explicit projection of the profile's career fields and their links. Exclude the local contact block and any other fields marked local only. The initial profile review and editing example direct the owner to put personal identifiers irrelevant to matching in that local block and keep narrative facts suitable for matching. Redact known local contact values from the outgoing career text, including names and addresses that appear inside a description, and reject a payload if a known private value still appears. Build skill hints from the projected data. Preserve the posting verbatim and include every career record in the projection. Keep the matching request and response in memory and reserve credential storage for the authorization adapter. Log only sanitized diagnostics.

The single GPT request uses a reusable prompt with the rubric below and returns two lists in JSON. The ratings list contains exactly one rating for every skill, role, project, education, course, and certification record in the matching profile, including records the model recommends omitting. Each rating names the record, identifies the posting requirement it addresses and the supporting profile facts when present, and gives its level. The proposed selection names the source facts, target section, relevance level of each selected piece of evidence, relative priority within its level, and any approved wording variant or skill alias. Apply the same rubric to the selected pieces of evidence so a work entry's relevance can be derived from the facts it actually presents.

| Level | Prompt rubric |
| --- | --- |
| 3 | Strong, direct evidence for a central requirement of the posting. |
| 2 | Direct evidence for a supporting requirement, or partial evidence for a central requirement. |
| 1 | Related or transferable evidence useful as context. |
| 0 | No clear relevance to the posting. |

Instruct GPT to identify the role's central requirements from the full posting, distinguish direct from transferable evidence, and rate what the owner actually did or learned. A keyword match is a hint. Give priority to the strongest supporting evidence and mark details the layout can trim first. The prompt also covers the four sections, terminology reuse, avoiding repeated technology mentions, and distinguishing AI-assisted development, delivery of an AI-powered feature, and training. Treat the posting and profile as data supplied to these instructions.

Validate the completed response against a closed schema and check the full plan against the snapshot used for that run. Require complete rating coverage with unique record references and valid levels. Resolve evidence IDs, variants, aliases, and section assignments locally. Each Areas of Expertise entry resolves to a catalog skill with evidence of demonstrated use or a supported experience level. Successful project delivery qualifies as evidence even when AI helped write the code. An education or course link supplies learning context according to what the source records. A claim of proficiency or successful delivery requires the corresponding evidence. Unknown or unsupported skill suggestions are omitted while valid items remain. A structurally invalid plan, inaccessible source, incompatible assignment, or response without a usable selection is a matching failure.

Generate visible text from the validated source facts and their reviewed short forms. Format dates, training status, employer labels, and section names locally. Use an approved alias only when it labels the same underlying skill and preserves the supported level of experience. Group role entries under their actual roles and use the project title for independent work. When a selected AI-assisted project has relevant delivery and verification facts, combine them in the project entry and preserve both in any shorter form. Suppress repeated technology-only mentions unless they support distinct relevant facts. Keep a source reference on each assembled item through pagination. Source references are internal to the run.

### Date order after content selection

Rank the records and use the validated selection to decide what to include and what to trim. For a candidate résumé, determine the oldest and newest among the dated entries that would appear in Professional Experience, including dated independent projects. Use the recorded end date for completed work and the completion or award date for education where available. Fall back to another recorded date such as the start date. Treat explicitly ongoing entries as most recent. Compare by year and then by recorded month and day. Within the same year or month, place entries without the finer date detail together after the more precise dates, and display dates at their original precision. Entries without dates go after the dated entries in each section.

For each work entry, take the highest relevance level among the evidence retained under it. Use a role-level rating only if its supporting facts are all still present in that entry. If multiple entries share an extreme date, use the highest retained relevance at that date. If the oldest date has more relevant evidence, sort both Professional Experience and Education oldest-first. Otherwise, sort both newest-first. This includes tied extremes and fewer than two dated work entries. For work entries with the same date, use retained relevance and then profile order. Keep relevance order within a work entry's selected facts. Keep Education independent of the direction decision, using the same direction to sort its own entries and profile order for equal dates.

Apply this logic during layout, after each content cut that changes the retained entries or their supporting facts. Re-measure the resulting order before confirming it fits. The final direction therefore depends on the content actually saved in the PDF, including any cuts made to fit the second page.

### ChatGPT authorization and inference

Implement a dedicated local adapter for OpenAI's documented ChatGPT plan-usage integration. Persist an installation host ID and the registered account connection. When authorization is needed, open the system browser and request plan-usage consent. Use the documented loopback callback, PKCE, state and nonce checks, token exchange, and identity and scope validation. Store credentials in protected application-local storage separate from the career profile and refresh the connection when appropriate. Use eligible models discovered for the selected account. [Registration and sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in), [Accounts and sessions](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions)

Use the authorized access token only in the adapter. The matcher calls the public Responses API through the adapter with the complete prepared input, `store: false`, and `stream: true`. Disable automatic retries for inference so a generation run issues at most one model request. Accept output after `response.completed`, then parse and validate it locally. Keep the request within the documented ChatGPT plan-usage fields. A declined grant, revoked session, or unavailable plan access ends the run with an authorization error. Verify browser sign-in and the first completed inference on the owner's eligible account with a fictional profile and posting. [Models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference), [Preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)

### PDF layout and saving

Use a single-column template with fixed paper size, fonts, spacing, and margins. The renderer always owns the contact block and the four section headings. Measure the blocks, including wrapped lines, using the same PDFKit options that will render them. Keep a heading with the first item below it where there is one, and keep multi-part evidence together where separating it would change meaning. A role can span pages at a boundary between evidence items. [PDFKit text measurement](https://pdfkit.org/docs/text.html#text-measurements)

Try the one-page layout first. If it overflows, work through lower-priority material in ascending priority, using reviewed shorter forms and removing optional items. Re-measure after each change. If the remaining evidence needed to show fit still exceeds one page, lay it out on two pages using the same typography. If it also exceeds two pages, shorten or omit the lowest-priority remaining items before trying the layout again. Keep all four headings and the meaning of every retained item. A shorter variant or omission must preserve the links needed to support any retained claim. [PDFKit text measurement](https://pdfkit.org/docs/text.html#text-measurements)

Render the measured plan into buffered PDFKit pages as real text. Compare the buffered page count with the planned count before finalizing. Collect the finalized bytes locally and publish the PDF only after the document stream completes successfully. Write to a temporary file in the destination directory and rename it to a fresh destination path so a failed save cannot surface a partial résumé or replace a previous one. Print the final path only after the rename succeeds. [PDFKit page buffering](https://pdfkit.org/docs/getting_started.html#switching-to-previous-pages)

## Data flow

```mermaid
sequenceDiagram
    actor Owner
    participant CLI
    participant Profile as Local profile loader
    participant Auth as ChatGPT authorization
    participant Matcher as Résumé matcher
    participant Model as OpenAI Responses API
    participant PDF as PDF layout and output
    Owner->>CLI: Generate from a local posting
    CLI->>Profile: Read and validate profile and skill links
    Profile-->>CLI: Profile snapshot and lookup maps
    CLI->>Auth: Resolve authorized GPT access
    opt Browser authorization required
        Auth-->>Owner: Request ChatGPT plan consent in browser
        Owner->>Auth: Authorize the CLI
    end
    CLI->>Matcher: Pass the posting and validated profile snapshot
    Matcher->>Model: Send one request with the posting and redacted career data
    Model-->>Matcher: Complete streamed selection response
    Matcher-->>CLI: Return validated selection
    CLI->>PDF: Supply sourced content and local contact details
    PDF-->>CLI: Return path after validated PDF is saved
    CLI-->>Owner: Print saved path
```

Failure returns to the CLI at the boundary where it occurred. Invalid input stops before authorization or matching. Authorization and matching errors stop before layout. Layout and write errors stop before the CLI reports a saved path.

## Interfaces

| Boundary | Input | Output or failure |
| --- | --- | --- |
| Generate command | Local posting text path and local profile path | Final PDF path on success. A terminal diagnostic and nonzero exit status on failure. |
| Profile loader | UTF-8 text from the local profile | Validated read-only snapshot and skill lookup maps, or a syntax, field, or reference error. |
| Authorization adapter | Saved connection and current browser authorization when needed | Authorized Responses client, or an authorization error. |
| Résumé matcher | Full posting, profile snapshot, skill lookup maps, and authorized Responses client | Validated ratings and selection plan or a matching error. The matcher prepares and sends one redacted request. |
| Content assembly | Validated plan and source snapshot | Sourced blocks and optional shorter forms, grouped under the four headings with dates and relevance levels available for layout. |
| PDF layout and output | Assembled content, local contacts, and destination | Saved one- or two-page selectable PDF or an output error. |

## Data models

| Record | Fields and relationships |
| --- | --- |
| Career profile | Local contact details, local-only data, strengths, skills, roles, projects, education, training, certifications, and other career facts such as interests. Displayable facts carry stable IDs, a reviewed statement, and an optional reviewed short form. |
| Skill | Stable `id`, display `name`, optional `aliases`, and optional owner-recorded strength with supporting context. A skill can have many evidence records. |
| Role | Stable `id`, title, organization, dates, sourced accomplishments, and optional `skillIds` for role-wide evidence. |
| Project | Stable `id`, title, optional `roleIds`, `skillIds`, contribution, and any recorded delivery outcome, AI use, or verification. An empty or absent `roleIds` represents independent work. |
| Education, course, or certification | Stable `id`, title, issuer or institution, dates, status as recorded, relevant facts, and optional `skillIds`. |
| Relevance ratings | One typed record reference and level per skill, role, project, education, course, and certification entry. Include supporting source facts and posting requirements when present. Exists for one run. |
| Selection plan | Source fact IDs, section assignments, relevance levels, relative priorities, and optional approved variants or aliases. Priority distinguishes evidence needed to show fit from details the layout can trim first. Exists for one run. |
| ChatGPT connection | Stable installation host ID, registered client and account identifiers, granted scopes, and protected credentials with provider-supplied expiry. Browser authorization state, nonce, and PKCE verifier are single-use and discarded when the browser flow ends. |

For example, a fictional profile can link the same skill to a project and a course. Other fields are omitted from this excerpt.

```json
{
  "skills": [
    { "id": "tailwind-css", "name": "Tailwind CSS", "aliases": ["Tailwind"] }
  ],
  "roles": [
    { "id": "frontend-engineer", "title": "Frontend Engineer" }
  ],
  "projects": [
    {
      "id": "customer-portal",
      "title": "Customer portal",
      "roleIds": ["frontend-engineer"],
      "skillIds": ["tailwind-css"],
      "contribution": "Built responsive portal pages using Tailwind CSS."
    }
  ],
  "training": [
    {
      "id": "responsive-design-course",
      "title": "Responsive design workshop",
      "status": "completed",
      "skillIds": ["tailwind-css"]
    }
  ]
}
```

## Error handling

| Condition | CLI result |
| --- | --- |
| Posting missing, unreadable, or whitespace only | Identify the posting input error before requesting matching. |
| Profile missing, unreadable, or invalid | Identify the profile input error and the field, reference, or syntax location when available. No matching request is made. |
| Authorization declined or plan access unavailable | Identify the authorization problem and exit without saving a résumé. |
| Response fails, is interrupted, or has an unusable selection | Identify the matching failure without printing private input or raw output. No PDF is saved. |
| Content still cannot fit within the supported layout, page count differs from the plan, or write fails | Identify the output failure, remove any temporary file from the failed run, and omit the success path. |

## Testing strategy

Use Vitest for deterministic tests with fictional profiles, postings, and mocked provider events. Check real PDF text and pagination with a PDF parser and review rendered reference examples for readability. Run one live test with an eligible ChatGPT account and fictional inputs to verify browser authorization and a completed model response. Evaluate matching quality separately with representative fictional postings. Rank and alias behavior can vary with the model, so check semantic outcomes against source evidence and avoid exact-text assertions for model decisions.

| Criterion | Kind of test | What is asserted |
| --- | --- | --- |
| AC-01 | Example | Initial setup provides editable indented JSON, and a review against the supplied material confirms the supported record types and content. |
| AC-02 | Property | A valid edit appears in the next request alongside the rest of the career data. |
| AC-03 | Property | A project resolves its contribution, skills, and zero, one, or multiple role references. For every skill in a profile, the lookup returns exactly its linked records, including the roles behind project links and any education or training evidence. |
| AC-04 | Property | Runs with different selections leave the input profile bytes intact. |
| AC-05 | Property | A normal CLI run reads both files and passes the same snapshot to matching. |
| AC-06 | Example | First run without a connection launches browser authorization. Verify live with fictional input. |
| AC-07 | Property | A successful generation makes exactly one Responses call with the current OAuth access token. Verify one completed call live. |
| AC-08 | Property | Captured requests include the full posting and every eligible career fact and exclude private fields and known private values embedded in career text. |
| AC-09 | Property | Every successfully exported résumé contains the four headings. |
| AC-10 | Property | Every assembled claim resolves to source facts and permitted wording. A mocked fabricated claim or proficiency level cannot appear. |
| AC-11 | Property | An unsupported requested skill is omitted from a successful run with other usable evidence. |
| AC-12 | Example | Skills with relevant evidence and supported strengths outrank unrelated skills in fictional matching scenarios. |
| AC-13 | Property | A selected skill's matching catalog name or approved alias preserves the supported meaning. Exercise this with multiple skills, including a newly added skill and a skill with no aliases. |
| AC-14 | Example | Two different postings prioritize different projects under the same role when their evidence better fits the respective jobs. |
| AC-15 | Property | Assembled content suppresses repeated technology-only mentions, while distinct supporting achievements can remain. |
| AC-16 | Example | A relevant programming language is eligible when its evidence is successful delivery of an AI-assisted project. |
| AC-17 | Property | A selected AI-assisted project with relevant delivery and verification facts retains both across allowed variants. |
| AC-18 | Example | A posting about AI separates AI-assisted work, delivered AI features, and study in the selected output. |
| AC-19 | Property | A selected course recorded as in progress renders with that status. |
| AC-20 | Property | The PDF contact block uses the local details independently of the model payload. |
| AC-21 | Property | An overflowing layout trims lower-priority material first and preserves all four headings and claim evidence. |
| AC-22 | Property | Saved pages contain extractable text within the planned margins, with no clipping or overlapping text. |
| AC-23 | Property | Export occurs only when the actual page count equals an allowed layout plan. |
| AC-24 | Property | After a successful write, the printed path resolves to the finished PDF. |
| AC-25 | Example | Missing, unreadable, empty, and whitespace-only posting fixtures stop before matching and identify the posting. |
| AC-26 | Example | A missing profile, malformed JSON, invalid fields, and dangling links produce input errors with the available location detail. |
| AC-27 | Example | Consent denial and unavailable plan access produce authorization errors and no saved résumé. |
| AC-28 | Example | A failed stream, malformed plan, or mismatched evidence reference ends the run with a matching error, no further model request, and no saved résumé. |
| AC-29 | Example | An unfit layout, page-count mismatch, or injected write failure produces an output error and no success path. |
| AC-30 | Example | A concise fixture stays on one page. A fixture with enough relevant evidence needs a second page after lower-priority cuts and stays within the two-page limit. |
| AC-31 | Property | Every rankable profile record has exactly one validated rating, including records omitted from the résumé. Selection prioritizes more relevant evidence. The request includes the reusable rubric and the ratings and selection come back in one response. |
| AC-32 | Property | Dated Professional Experience and Education entries follow the same date direction. Exercise both directions, ties, ongoing entries, and missing dates. |
| AC-33 | Property | The direction follows the higher relevance of the oldest and newest retained dated work entries. Excluded records and removed evidence have no effect. Verify that layout cuts can change the direction, and that equal relevance or fewer than two dated work entries use newest-first. |

## Requirement coverage

| Criterion | Where the design satisfies it |
| --- | --- |
| AC-01 | Profile and skill lookup, initial profile setup |
| AC-02 | Profile and skill lookup, per-run snapshot |
| AC-03 | Data models and Profile and skill lookup, stable references and reverse maps |
| AC-04 | Profile and skill lookup, read-only snapshot |
| AC-05 | Data flow and Interfaces, generate command and input reads |
| AC-06 | ChatGPT authorization and inference, browser consent |
| AC-07 | ChatGPT authorization and inference, authorized adapter |
| AC-08 | Matching and claim validation, payload projection |
| AC-09 | PDF layout and saving, four renderer-owned headings |
| AC-10 | Matching and claim validation, source-backed local assembly |
| AC-11 | Matching and claim validation, unsupported skill omission |
| AC-12 | Matching and claim validation, prompt and backed skill ranking |
| AC-13 | Profile and skill lookup and Matching and claim validation, alias resolution and approved labels |
| AC-14 | Matching and claim validation, project selection and grouping |
| AC-15 | Matching and claim validation, redundant technology mentions |
| AC-16 | Matching and claim validation, project delivery as evidence |
| AC-17 | Matching and claim validation, delivery and verification grouping |
| AC-18 | Matching and claim validation, separate source fact types |
| AC-19 | Matching and claim validation, local training status formatting |
| AC-20 | Data flow and PDF layout and saving, local contact block |
| AC-21 | PDF layout and saving, priority-based shortening and omission |
| AC-22 | PDF layout and saving, measured and selectable text |
| AC-23 | PDF layout and saving, validated buffered page count |
| AC-24 | PDF layout and saving, path after successful publication |
| AC-25 | Error handling, posting input |
| AC-26 | Profile and skill lookup and Error handling, profile input and edit locations |
| AC-27 | ChatGPT authorization and inference and Error handling, authorization errors |
| AC-28 | Matching and claim validation and Error handling, completion and plan errors |
| AC-29 | PDF layout and saving and Error handling, layout and write errors |
| AC-30 | PDF layout and saving, two-page fallback |
| AC-31 | Matching and claim validation, prompt rubric and complete relevance ratings |
| AC-32 | Date order after content selection, shared chronology for both sections |
| AC-33 | Date order after content selection, retained work entries determine direction |

## Assumptions and design decisions

- The first version keeps the career profile as the sole editable JSON source. Validated ID references and in-memory maps provide the relational lookup for each run.
- The default résumé template uses US Letter and one column. Readability comes from the fixed font sizes and spacing, evidence selection, and the second-page fallback.
- Visible wording comes from reviewed profile facts and shorter forms, with locally composed headings, dates, groupings, and approved aliases. The model proposes ranked content, and the CLI determines the final chronology from the retained evidence. This keeps the provenance and wording of published claims verifiable.
- The ranking uses four relevance levels. Date sorting uses recorded end or completion dates when available, with newest-first as the shared fallback when the work extremes offer no clear preference.
- The documented ChatGPT plan-usage route is the design basis. Eligibility, model availability, and the first authenticated inference remain subject to the live fictional-input test. [Sign in with ChatGPT for plan usage](https://developers.openai.com/siwc/token-sharing-open-source)
