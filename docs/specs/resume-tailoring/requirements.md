# Résumé tailoring

## Summary

CVOptimizer helps a Ruby on Rails full-stack engineer tailor a résumé to a job posting from the command line. It draws on an editable career profile to produce a readable PDF that highlights relevant skills and demonstrates them with work the owner can substantiate. The résumé uses one page when the relevant material fits and up to two pages when it needs more space.

## User stories

### Maintain a career profile

As the résumé owner, I want one editable record of my career so I can reuse it across applications and add work that was missing from an earlier résumé.

#### Acceptance criteria

**AC-01**  
WHEN initial setup is complete  
THE SYSTEM SHALL make a reusable local JSON career profile available to the owner, with indented formatting and descriptive field names for editing in a text editor. The initial entries come from a one-time review of the supplied résumés and notes and cover the documented experience, education, courses, certifications, skills, projects, and other job-relevant information, such as interests.

**AC-02**  
WHEN the owner adds or updates valid career entries directly in the local JSON and starts a new tailoring run  
THE SYSTEM SHALL use the added or updated entries alongside the rest of the profile for that run.

**AC-03**  
WHEN the owner records a skill used on a project  
THE SYSTEM SHALL let the owner record their contribution and link the project to the role or roles where it took place, with support for independent projects as well.

**AC-04**  
WHEN a tailoring run leaves a skill, project, or role out of the generated résumé  
THE SYSTEM SHALL keep that information available in the career profile for future runs.

### Run matching with authorized access

As the résumé owner, I want to run tailoring from a saved posting and authorize matching with my ChatGPT account so I can generate a résumé from the terminal.

#### Acceptance criteria

**AC-05**  
WHEN the owner starts a tailoring run from the command line with a readable posting file containing non-whitespace text and a valid local career profile  
THE SYSTEM SHALL read the posting and career profile for the run.

**AC-06**  
WHEN a tailoring run needs ChatGPT authorization  
THE SYSTEM SHALL request the owner's authorization in the browser through Sign in with ChatGPT.

**AC-07**  
WHEN the owner has authorized matching through Sign in with ChatGPT  
THE SYSTEM SHALL use that authorized GPT access for the run's model call.

**AC-08**  
WHEN the system sends the matching request to the model  
THE SYSTEM SHALL include the full job posting and the full career profile with the owner's name, email, phone number, address, and other personal details irrelevant to matching removed.

### Select and phrase supported experience

As the résumé owner, I want the résumé to highlight the best evidence for the role so a recruiter can quickly see what I bring to it.

#### Acceptance criteria

**AC-09**  
WHEN a tailoring run produces a résumé  
THE SYSTEM SHALL include the four sections **Profile**, **Areas of Expertise**, **Professional Experience**, and **Education**.

**AC-10**  
WHEN the system selects career claims or changes their wording or order  
THE SYSTEM SHALL express each résumé claim as a faithful statement of facts supported by the career profile.

**AC-11**  
WHEN the posting asks for a skill with no supporting evidence in the profile  
THE SYSTEM SHALL omit that skill claim and continue tailoring with the available evidence.

**AC-12**  
WHEN the system selects entries for Areas of Expertise  
THE SYSTEM SHALL choose from the owner's strongest supported skills and supported skills called for in the posting, giving priority to those that best fit the role.

**AC-13**  
WHEN terminology from the posting accurately describes a selected skill or accomplishment  
THE SYSTEM SHALL use that terminology while preserving what the owner did and the level of experience the profile supports.

**AC-14**  
WHEN the system selects projects and accomplishments for Professional Experience  
THE SYSTEM SHALL favor the work that best demonstrates skills relevant to the posting, including individual projects within a role.

**AC-15**  
WHEN several roles used the same technology and repeating it adds no distinct relevant evidence  
THE SYSTEM SHALL omit the redundant mentions in Professional Experience.

**AC-16**  
WHEN the profile contains a successful project delivered in a programming language relevant to the posting  
THE SYSTEM SHALL treat that delivery as evidence that can qualify the language for Areas of Expertise, including when AI helped write the code.

**AC-17**  
WHEN an AI-assisted project is selected and the profile records relevant delivery and verification details  
THE SYSTEM SHALL describe what the owner delivered and how they verified it at the level supported by the profile.

**AC-18**  
WHEN a posting emphasizes AI and the profile separately records AI-assisted development, delivery of an AI-powered feature, or AI-related training  
THE SYSTEM SHALL present any selected evidence as the activity it actually describes.

**AC-19**  
WHEN the résumé includes training that the profile records as in progress  
THE SYSTEM SHALL describe the training as in progress.

**AC-31**  
WHEN a tailoring run evaluates a posting against a valid career profile  
THE SYSTEM SHALL assess the relevance of each skill, role, project, and education entry, including courses and certifications, against the posting using the same rubric and use the resulting ranking to prioritize content for the résumé.

**AC-32**  
WHEN the system orders the entries retained for Professional Experience and Education  
THE SYSTEM SHALL order each section's dated entries chronologically in the same direction.

**AC-33**  
WHEN the system chooses the chronology direction for the résumé  
THE SYSTEM SHALL start both sections at the end that contains the more relevant of the oldest and newest retained dated work entries, based on the evidence retained for each entry. Use newest-first when their relevance is equal or fewer than two work entries are dated.

### Save a résumé for review

As the résumé owner, I want a concise PDF and its location in the terminal so I can review it before applying and keep relevant evidence when it needs a second page.

#### Acceptance criteria

**AC-20**  
WHEN the career profile contains contact details for the résumé and the run generates the PDF  
THE SYSTEM SHALL populate the résumé's contact block locally from those details.

**AC-21**  
WHEN the selected content exceeds the space available in the one-page layout or in the two-page fallback layout  
THE SYSTEM SHALL first summarize or remove lower-priority content, which can include shortening or omitting roles, while preserving the four sections and the meaning of the retained claims.

**AC-22**  
WHEN a run saves a résumé for review  
THE SYSTEM SHALL save a readable PDF with selectable résumé text and margins that contain the content without overlap or clipping.

**AC-23**  
WHEN a run prepares to save the finished PDF  
THE SYSTEM SHALL confirm it contains one page, or exactly two pages when the fallback condition applies, before saving it as the résumé for review.

**AC-24**  
WHEN a run successfully saves the PDF  
THE SYSTEM SHALL print the saved file's path in the terminal.

**AC-30**  
WHEN the evidence selected to demonstrate fit for the role still cannot fit readably on one page after lower-priority material has been summarized or removed  
THE SYSTEM SHALL use a second page for that evidence within a two-page total limit.

## Edge cases and errors

**AC-25**  
WHEN the run detects a posting file that is missing, unreadable, or contains only whitespace or no text  
THE SYSTEM SHALL identify the posting input error in the terminal and end the run before requesting matching.

**AC-26**  
WHEN the run detects a local career profile that is missing, unreadable, or invalid  
THE SYSTEM SHALL identify the profile input error in the terminal and end the run before requesting matching. For invalid content, the error identifies the field or JSON syntax location when available.

**AC-27**  
WHEN the owner declines browser authorization or matching fails because authorized access is unavailable  
THE SYSTEM SHALL report the authorization failure in the terminal and end the run without saving a résumé.

**AC-28**  
WHEN the matching service fails while authorized access is available, or the run cannot obtain a validated selection supported by the profile  
THE SYSTEM SHALL report the matching failure in the terminal without saving a résumé from that run.

**AC-29**  
WHEN the run cannot produce a readable PDF within the two-page limit or cannot save it  
THE SYSTEM SHALL report the output failure in the terminal without reporting a saved résumé path as a success.

## Verification constraints

- Verify the CLI sign-in and first model call with a fictional career profile and job posting.
- Use fictional career profiles in tests. Keep real career data and résumé PDFs out of version control.

## Out of scope

- Finding job postings or submitting applications.
- A web interface for editing the profile or generating a résumé.
- A reusable importer for résumés or notes. The first version starts with a reviewed profile that the owner can edit locally.
