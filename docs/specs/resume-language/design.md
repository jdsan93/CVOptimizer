# Résumé language from the job posting — Design

## Overview

The existing matching request will assess the posting’s language and supply localized wording for the career evidence selected in that request. The CLI will validate the response and assemble the résumé from profile references. PDFKit will check how the localized text wraps in the existing template before rendering and saving the PDF.

## Architecture

### Posting assessment and matching

Extend `matchResume` in `src/matcher.ts`. Keep the relevance rubric, ratings, selection, and existing profile redaction. Use the same request to return two posting signals.

- `allSubstantiveTextIsSpanish`, true only when the posting contains substantive prose and all of it is Spanish. Assess the complete posting, including duties, qualifications, and application instructions. Treat isolated job titles, employer names, product names, and technical terms as incidental.
- `englishCvRequest`, an optional exact excerpt from the posting that explicitly asks for a CV in English. A qualification such as “nivel avanzado de inglés” can affect relevance ratings and leaves this field absent.

The prompt uses the same precedence as the local language decision. Use Spanish only when the Spanish signal is true and the English CV request is absent. Use English in the other cases, including an ambiguous posting. The local decision derives the language from those validated signals and checks that it matches the language declared for the returned wording. Check that any English CV excerpt occurs verbatim in the posting.

The prompt treats the posting and profile as data. It asks GPT to retain wording that already fits the output language and translate only the selected display fields and their needed variants. Localized text must preserve the source’s facts, level of responsibility, quantities, qualifications, and scope. Preserve names and conventional terms where appropriate. Keep locale-specific labels, dates, and affiliations under local control.

### Source resolution and localized assembly

Extend `assembleResume` in `src/resume-content.ts` to read localized wording by stable profile reference. Resolve source records, skill eligibility, aliases, duplicate evidence, role grouping, and priority from the original validated data. These operations use the source IDs and source wording, so a translation cannot change what a line counts as evidence for.

For each visible field, use the validated wording for the exact source field and output language. Compute the existing default skill labels from the redacted skill catalog and posting before the request and include them as hints. The model provides wording for the default label or for the approved alias it explicitly selects. Local assembly resolves that choice before using the corresponding wording. Keep organization and institution names as recorded. Render generic titles in the selected language and preserve official titles or credential names when their wording matters. Use local date values and statuses.

The matching prompt requests wording for all potentially visible parts of its selection, including parent role titles and titles for projects shown under roles. For each selected AI-assisted project with both delivery and verification evidence, request wording for the selected facts and the first fact of each kind in profile order, which assembly can use when it adds missing evidence. Local assembly checks coverage as it resolves these paths. When it combines source facts in one paragraph, it joins their localized text and retains all source IDs. Any shorter form of the paragraph retains both the delivery and verification evidence. Localized versions of reviewed `shortText` fields provide the available shorter wording. If one part has no reviewed short form, keep that part’s localized full wording in the shorter paragraph.

### Localized PDF layout

Pass the selected language with the assembled content to `src/resume-pdf.ts`. A local strings table supplies the four headings, the in-progress status, and the open date range label. Use **Perfil**, **Áreas de especialización**, **Experiencia profesional**, and **Educación** for the Spanish headings. Use **en curso** for the training status and **Actualidad** for the open date range. Keep numeric date precision as recorded and let chronology operate on the profile dates. Add contact details locally as before.

Build page groups with the actual localized headings, labels, entries, and body text. Measure wrapping through PDFKit with the same font, size, width, margins, and spacing used to render. Apply the current relevance and optionality rules to shorten or remove lower-priority material before falling back to a second page. Evaluate a short variant using its localized text and use it for fitting when it reduces measured space. Rebuild the groups and re-measure after each cut, including when the retained work evidence changes the shared chronology direction.

Keep the one-page preference, two-page limit, four headings, and readable template. Render only a fitting plan. Verify the actual buffered page count against the plan before returning the PDF buffer to the existing publisher.

## Data flow

```mermaid
sequenceDiagram
    actor Owner
    participant CLI
    participant Matcher
    participant GPT
    participant Assembly
    participant PDFKit
    Owner->>CLI: Run generate with a posting and profile
    CLI->>Matcher: Pass the posting and profile snapshot
    Matcher->>GPT: Send one request with redacted career data and the posting
    GPT-->>Matcher: Return language signals, ratings, selection, and wording
    Matcher-->>CLI: Return the validated match plan and language
    CLI->>Assembly: Resolve selected content and wording against the profile
    Assembly-->>CLI: Return localized content with source IDs
    CLI->>PDFKit: Measure and render with the localized text and local contacts
    PDFKit-->>CLI: Return a verified one- or two-page PDF buffer
    CLI-->>Owner: Save the PDF and print its path
```

## Interfaces

| Boundary | Input | Output or failure |
| --- | --- | --- |
| `matchResume` | Complete posting, validated profile, existing Responses client | Ratings and selection, the derived language, and validated source-keyed wording. Invalid responses produce a `MatchingError`. |
| `assembleResume` | Validated match plan, profile snapshot, and posting | Localized `ResumeContent` with the current section structure, source IDs, priorities, and dates. Missing wording for a required source field produces a `MatchingError`. |
| `renderResumePdf` | `ResumeContent` carrying the chosen language and local contact details | A readable one- or two-page PDF buffer with selectable text, or an `OutputError`. |
| `generateResume` | Existing CLI inputs | The published PDF path after successful rendering, or the existing terminal error path. |

## Data models

| Value | Fields and relationships |
| --- | --- |
| Posting assessment | `allSubstantiveTextIsSpanish` and optional `englishCvRequest`. Valid for the current posting only. |
| Localized wording | Declared language `en` or `es`, and a list of rows with a source ID, field, and display text. Supported fields are fact text, reviewed short fact text, record title, and skill label. A skill label also identifies the exact catalog name or alias it represents. |
| `ResumeContent` | Chosen language plus the existing records, dates, priorities, source IDs, and display text. Display text and shorter variants are ready for layout. |

Use the existing closed-schema validation pattern. Reject unknown fields, empty wording, duplicate wording keys, invalid source and field combinations, and skill labels whose source name or alias fails the catalog and selection checks. Resolve wording references against the snapshot sent for matching and apply them only to the corresponding locally resolved fields. Retain the existing checks on ratings, relevance evidence, selection, and aliases. The profile JSON format and storage stay as they are. The assessment and wording exist only for the current run.

## Error handling

| Condition | CLI behavior |
| --- | --- |
| Valid posting whose language is unclear | Use the English default and continue matching. |
| Invalid posting or profile, authorization failure, or incomplete model response | Use the existing input, authorization, or matching error path. |
| Invalid language signals or wording, a mismatched declared language, or missing wording for a source field the PDF needs | Report a matching error without exposing the raw response or saving a PDF. The run still makes at most one matching request. |
| The localized layout still exceeds two pages after fitting, or rendering produces a different page count from the plan | Report an output error. The publisher receives no PDF buffer for that run. |

Validation checks structural correspondence to the profile. Translation fidelity relies on the source-specific prompt and is evaluated with representative bilingual examples. Source IDs alone cannot verify that two phrases have the same meaning.

## Testing strategy

Use the existing Vitest suites and fictional profiles. Mock the Responses boundary for deterministic checks of validation and document assembly. Use `pdfjs-dist` to extract text and count pages. Review a live CLI result from one matching request with a fictional Spanish posting and profile to exercise the model’s language judgment and translation.

| Criterion | Kind of test | What is asserted |
| --- | --- | --- |
| AC-01 | Property and examples | An explicit English CV request yields English with either value of the Spanish signal. Exercise a Spanish posting that asks for an English CV and gives no proficiency requirement. |
| AC-02 | Property and examples | A true Spanish signal without an English CV request yields Spanish. Review model results for Spanish prose with an English job title, technical terms, and an advanced English qualification. |
| AC-03 | Property and examples | The remaining signal combination yields English. Review English, mixed, and unclear posting examples, including a Spanish description with an English requirements section. |
| AC-04 | Property | Extracted PDF text contains the four localized headings for both languages. |
| AC-05 | Property and examples | Extracted text uses localized prose, skill labels, statuses, and date labels. Exercise a reviewed short variant used by the paginator and an official name preserved in the text. |
| AC-06 | Property and examples | Every rendered field resolves to its approved source field. Review translations that include quantities, qualifications, dates, and AI-assisted work with separate delivery and verification facts. |
| AC-07 | Property and examples | PDFKit uses the same localized groups for measuring and rendering. Compare a short English fixture with a Spanish version whose added wrapping changes the fit decision. |
| AC-08 | Property and examples | Localized overflow first uses eligible shorter wording or drops lower-priority content. Verify that all headings survive, stronger evidence is retained, and the second page is used when the remaining evidence needs it. |
| AC-09 | Example | A fixture still too long after permitted cuts produces the output error, publishes no PDF, and prints no success path. |

Also verify that a successful CLI run makes one Responses call, that the request excludes contact data, that the PDF includes it locally, and that invalid wording stops the run before publication.

## Requirement coverage

| Criterion | Where the design satisfies it |
| --- | --- |
| AC-01 | Posting assessment and matching, explicit English CV request and precedence |
| AC-02 | Posting assessment and matching, Spanish signal and incidental terms |
| AC-03 | Posting assessment and matching, English default |
| AC-04 | Localized PDF layout, local heading strings |
| AC-05 | Source resolution and localized assembly, localized PDF layout |
| AC-06 | Source resolution and localized assembly, source checks and fidelity review |
| AC-07 | Localized PDF layout, measurement with the final text and rendering options |
| AC-08 | Localized PDF layout, shorter variants and priority-based cuts |
| AC-09 | Error handling, failure before publication |
