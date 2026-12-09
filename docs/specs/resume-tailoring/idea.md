# Résumé tailoring

## Intent and context

CVOptimizer is for a Ruby on Rails full-stack engineer who also helps stakeholders define problems, weigh solutions, and choose what to build. Tailoring a résumé manually takes time away from other applications and family. The same roles often involve many of the same technologies, so listing them under every job makes the relevant experience harder to find. Newer work, such as AI-assisted development, can be important for a particular application even when it never appeared on an older résumé.

## Desired outcomes

- Build a reusable career profile that captures the evidence needed for many different job applications.
- Turn a job posting into a readable PDF that a recruiter can scan for the most relevant skills and the work that demonstrates them. Prefer one page and use up to two when that evidence needs more room.
- Give the owner a PDF ready for review, with every claim supported by the career profile.

## People and current situation

- The owner maintains the career information, chooses the posting, and reviews the finished résumé. The recruiter reads the résumé.
- The current CV has four sections. The owner adapts it by swapping out skills, adding evidence under the jobs where those skills were used, and shortening or dropping less relevant stories and roles.

## Desired behavior

### Build and maintain the career profile

Start with the owner's existing résumés and notes. Review the information and save it in a local JSON file formatted for direct editing in a text editor. Capture work experience, skills, projects, education, courses, certifications, and other relevant information such as interests. The owner can add to the profile as their career grows, and it can retain more detail than any individual résumé.

When the owner remembers a relevant skill or project, they can record what they did, how they used the skill, and which role or roles the work belongs to. Independent projects can also provide evidence. A skill that is displaced from one résumé stays available in the profile for future applications. Record training with its actual status so a course still in progress can be described accurately.

### Tailor the content to a posting

The owner runs CVOptimizer from the command line with a job posting saved as a text file. It considers the entire posting and the full career profile with personal details irrelevant to matching removed. It can summarize, reorder, and rephrase supported facts while preserving their meaning. If the posting asks for a skill the profile does not support, the tool omits the claim and continues.

Use one rubric to rank each skill, role, project, and education or training entry against the posting before selecting content. Once the résumé content is selected and trimmed, compare the oldest and newest dated work entries that are still included. Start both Professional Experience and Education at the more relevant end and order each section by date in that direction. Use newest-first if the comparison produces a tie or fewer than two work entries are dated.

Every résumé keeps **Profile**, **Areas of Expertise**, **Professional Experience**, and **Education**. Use Areas of Expertise for the owner's strongest skills and supported skills the posting calls for. Use the employer's terminology when it accurately describes the owner's experience. In Professional Experience, favor the projects and accomplishments that best demonstrate the relevant skills and avoid repeating the same technology across multiple roles. Shorten or omit roles when stronger evidence deserves the space. Relevant evidence may come from a single project, an older role, or recent training.

### Represent AI-assisted project experience

For an AI-focused posting, surface the evidence that fits the role. Using AI to improve day-to-day development, delivering an LLM-powered feature, and taking a course on agent-assisted or spec-driven development support different claims. Describe each at the level the profile supports.

A successful project in a programming language can qualify that language for Areas of Expertise even when AI helped write the code. When the project is selected, describe what the owner delivered and how they verified it if those details are recorded and relevant. The wording should reflect the demonstrated experience without inflating the owner's level of proficiency.

### Save the PDF for review

Generate a readable PDF with selectable text. Aim for one page by summarizing or removing lower-priority material. Use a second page if the remaining relevant evidence still needs more room. Verify the page count before saving and print the saved path in the terminal. Add contact details during local PDF generation.

## Scope

### Goals

- Create the initial career profile and generate tailored PDFs from local job posting files.
- Preserve the four résumé sections while adapting their content to the role.

### Non-goals and anti-goals

- Job search, application submission, and a web interface are outside the first version.
- Unsupported claims, redundant skill lists, and a cramped résumé undermine the result.

## Constraints and decisions

- Send the full posting and the redacted career profile to the model. Keep the owner's name, email, phone number, address, and other personal details irrelevant to matching on the device.
- Validate the career profile and the model's output before using them. Keep content selection separate from PDF rendering. Measure the selected content against the fixed template's available space before rendering.
- The project uses TypeScript on Node.js, npm, Vitest, and PDFKit. Use Sign in with ChatGPT through the owner's ChatGPT Plus plan as the preferred route. The local CLI requests browser authorization and uses it for one OpenAI Responses API request to select and prioritize the résumé content. Verify the CLI sign-in and first model call with a fictional profile and posting.
- Keep personal career data and actual résumé PDFs out of version control. Use fictional profiles in tests.
- **Builder calls.** Review the supplied résumés and notes once to assemble the initial profile. Maintain it through direct edits to the local JSON so the owner can update it between applications. Keep displaced skills in the profile so each posting can be considered against the full record.

## References and prior art

- [Project brief](../../../AGENTS.md) records the first-version scope and technology choices.
- The owner's current CV, supplied separately, is the reference for the four section names and the use of project evidence under roles.

## Handoff notes

Carry forward the difference between having evidence for a skill and selecting that skill for a particular posting. The exact ranking of supported facts and the PDF template details can be settled during requirements and design within the priorities above.
