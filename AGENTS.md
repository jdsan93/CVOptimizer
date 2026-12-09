# CVOptimizer

## Business objective

Apply for jobs quickly and effectively so I can give my family security and peace of mind.

## Current problem

Tailoring my résumé to each job posting can improve my chances of advancing in the hiring process. Doing it manually takes time I could spend on other applications or with my family.

## System objective

Maintain a career profile with my work experience, education, training, skills, projects, interests, and other information relevant to my job search. Compare a job posting's requirements with my profile and produce a PDF résumé that highlights the information most relevant to the role. Aim for one page and use up to two when the relevant evidence needs more room.

## Scope

### In scope for the first version

- Build the initial career profile from my existing résumés and notes. Review the information and save it in a reusable local JSON file that I can easily edit in a text editor to add experience. Include work experience, education, courses, certifications, skills, and other relevant information such as projects and interests.
- Generate the résumé from the command line. Read the job posting from a text file and use one GPT request to rank skills, roles, projects, and education against the posting and select the most relevant career information.
- Order Professional Experience and Education by date in the same direction. Choose the direction by comparing the relevance of the oldest and newest work entries that will appear in the résumé. Use newest-first when they tie or fewer than two retained work entries are dated.
- Save a PDF with selectable text and a clean, readable layout. Print the file path in the terminal. If the content exceeds one page, summarize or remove lower-priority material first. Use a second page if the remaining relevant evidence still does not fit readably.
- Use the career profile as the source of truth. The app can summarize, reorder, and rephrase information while preserving its meaning. Every claim in the résumé must be supported by the profile.

### Out of scope for the first version

- Job searches, application submissions, and a web interface. The first version ends with a PDF ready for my review.

## Technology stack

- Use **TypeScript on Node.js**, **npm** for dependency management, and **Vitest** for testing. Let the CLI call the matching and PDF generation functions directly.
- Use **Sign in with ChatGPT** as the preferred way to access GPT through my **ChatGPT Plus** plan. The local CLI requests my authorization in the browser and uses it for a single request to the OpenAI Responses API. Eligible requests count toward my plan's allowance. [Sign in with ChatGPT integration](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)
- Use **PDFKit** (`pdfkit`) to generate PDFs directly in Node.js. It supports selectable text, measures wrapped text before rendering, and exposes the page count while pages are buffered. [PDFKit text layout](https://pdfkit.org/docs/text.html) · [PDFKit page buffering](https://pdfkit.org/docs/getting_started.html)

## Implementation guidelines

- Write straightforward, readable TypeScript. Use clear function names and let TypeScript infer types when they are obvious. Validate the career profile and model output before using them.
- Separate content selection from PDF generation. Measure the selected content against the fixed template's available space before rendering. Shorten lower-priority content if necessary and confirm that the generated PDF meets the one-page preference and two-page limit before saving it.
- Send the full job posting and the complete career profile to the model so it can decide what to include. Keep my name, email, phone number, address, and other personal details irrelevant to job matching on my device. Add the appropriate contact details when generating the PDF locally.
- Use fictional career profiles for tests so they can be committed to the repository. Keep personal data and real PDFs out of version control.
- Verify the CLI's ChatGPT sign-in and first model call with a fictional profile and job posting.
