# Résumé language from the job posting

## Intent and context

CVOptimizer should produce a résumé in the language that fits the job posting, so the applicant can use the generated PDF without translating it by hand. The applicant uses English and Spanish and wants English as the default.

## Desired outcomes

The applicant runs the existing CLI with a job posting and gets one PDF in English or Spanish. The PDF’s section headings, labels, and résumé prose read consistently in the chosen language. Any translation preserves the meaning of the facts in the career profile.

## People and current situation

The applicant supplies a job posting as a text file and reviews the resulting PDF. The CLI uses one GPT request to match the posting against the career profile. Today the model selects profile entries, and the app assembles the PDF locally using fixed English section headings and wording from the profile.

## Desired behavior

### Spanish posting with no request for an English CV

When the posting is written in Spanish and leaves the CV language unspecified, the applicant gets a Spanish PDF. The result is Spanish even if the role requires advanced English. An English job title such as “Senior Software Engineer” in an otherwise Spanish posting still yields a Spanish PDF.

### Posting explicitly asks for an English CV

When the posting asks the applicant to submit a CV in English, the applicant gets an English PDF. This applies even if the instructions are written entirely in Spanish and the posting gives no English proficiency requirement.

### Default to English

When the posting is in English or contains substantive job information in another language alongside Spanish, the applicant gets an English PDF. For example, a Spanish description followed by a section of job requirements written in English yields an English PDF.

## Scope

Apply the selected language throughout the generated PDF, including the four existing section headings and the available résumé prose. Keep language selection automatic in the current CLI flow and support one output language per PDF.

## Constraints and decisions

- The applicant chose English as the default and Spanish for Spanish postings that do not ask for an English CV. An English proficiency requirement is relevant to matching the role and has no effect on the output language.
- The existing one-request limit, local handling of contact details, and PDF readability and page limits apply. The career profile remains the source of all résumé claims.
- **Proposed interpretation.** Treat isolated product names, employer names, and technical terms the same way as isolated English job titles when deciding whether the posting is in Spanish. Use the English default if the posting’s language is unclear.
- **Proposed presentation.** Preserve names, credentials, and technical terms when their official or conventional wording matters. Use the selected language for the surrounding prose and labels.
