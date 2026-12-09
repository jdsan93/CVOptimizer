# Résumé language from the job posting

## Summary

The résumé owner can use the existing CLI to generate a single PDF in English or Spanish. CVOptimizer chooses the language from the job posting so the owner can review the résumé without translating it by hand.

## User stories

### Choose the résumé language automatically

As the résumé owner, I want the posting to determine the PDF language so I can meet the employer’s expectations with the usual CLI command.

#### Acceptance criteria

**AC-01**  
WHEN the owner runs tailoring for a valid posting that explicitly asks applicants to submit a CV in English  
THE SYSTEM SHALL use English for the PDF regardless of the language of the posting.

**AC-02**  
WHEN the owner runs tailoring for a valid posting whose substantive text is entirely in Spanish and that contains no explicit request for an English CV  
THE SYSTEM SHALL use Spanish for the PDF.

**AC-03**  
WHEN the owner runs tailoring for a valid posting and neither AC-01 nor AC-02 applies  
THE SYSTEM SHALL use English for the PDF. This includes English postings, postings with substantive text in both Spanish and another language, and postings whose language is unclear. A job description in Spanish with job requirements written in English is a mixed-language posting.

For AC-02 and AC-03, substantive text includes the job description, duties, qualifications, and application instructions. The language of an isolated job title, employer name, product name, or technical term does not determine the language of the surrounding text. For example, “Senior Software Engineer” above a Spanish description and Spanish requirements still qualifies under AC-02. Required English proficiency, including advanced English, is a qualification to consider when matching the role. It does not count as an instruction to submit an English CV.

### Read the résumé in the selected language

As the résumé owner, I want the PDF to read consistently in the selected language so I can review and share it directly.

#### Acceptance criteria

**AC-04**  
WHEN a tailoring run generates a résumé PDF  
THE SYSTEM SHALL render its four section headings in the selected language. The headings identify Profile, Areas of Expertise, Professional Experience, and Education.

**AC-05**  
WHEN a tailoring run generates a résumé PDF  
THE SYSTEM SHALL render résumé prose and labels in the selected language, including any shorter wording used to fit the layout and any date or status labels expressed in words. Names, credentials, and technical terms may retain their official or conventional wording where it matters.

**AC-06**  
WHEN the résumé includes translated career information  
THE SYSTEM SHALL preserve the meaning of the source information, including dates, qualifications, and the scope of the owner’s work.

### Keep the localized résumé within two pages

As the résumé owner, I want the PDF to fit readably within two pages in either language so I can send it as generated. Spanish wording can take more lines than the equivalent English wording, even when both convey the same facts.

#### Acceptance criteria

**AC-07**  
WHEN a tailoring run checks whether the résumé fits on one or two pages  
THE SYSTEM SHALL base the fit decision on the text as it will appear in the selected language, accounting for how it wraps in the PDF layout.

**AC-08**  
WHEN the content in the selected language exceeds the space available on one page or in the two-page fallback  
THE SYSTEM SHALL first shorten or remove lower-priority content while preserving the selected language, the four sections, and the meaning of retained claims.

## Edge cases and errors

The résumé-tailoring requirements for invalid inputs, authorization, matching, and PDF output failures continue to apply. A valid posting with an unclear language uses the English default in AC-03. A missing, unreadable, empty, or whitespace-only posting follows the existing input error behavior.

**AC-09**  
WHEN the content in the selected language still cannot fit readably within two pages after AC-08  
THE SYSTEM SHALL report the output failure in the terminal without saving an over-limit PDF.

## Existing constraints

- Use one GPT request per tailoring run. Contact details remain local and the career profile remains the source of résumé claims.
- Save a readable PDF with selectable text. Prefer one page and use a second page when the remaining relevant content needs the space after AC-08.
- AC-04 applies the existing four-section requirement to both output languages. The existing chronology and saved-path behavior apply to both languages.

## Out of scope

- Manual résumé language selection through the CLI.
- Bilingual PDFs and output languages other than English and Spanish.
- Translating the career profile file, job posting, or terminal messages.
