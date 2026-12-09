# Live ChatGPT verification

Run this from the CVOptimizer project folder on a machine with Node.js, the npm dependencies installed, and a system browser. An eligible ChatGPT account is needed to grant plan usage. [Sign in with ChatGPT for plan usage](https://developers.openai.com/siwc/token-sharing-open-source)

1. Run `npm test && npm run typecheck` to verify the automated suite.
2. Run `npm run verify:live`. The command uses the committed fictional career profile and posting. For the initial sign-in, run with a fresh local connection and approve CVOptimizer in the browser when prompted.
3. Wait for a successful exit and an absolute PDF path in the terminal. Open that file and confirm it shows the fictional name Morgan Example, contains Profile, Areas of Expertise, Professional Experience, and Education, and has selectable text on one or two pages.
4. Record the command result, page count, and whether browser consent and generation completed in the T15 task outcome. The CLI saves the PDF only after a completed model response and validated layout. The automated CLI test checks the exact inference request count and what was sent to the model.

The authorization connection is stored under `.cvoptimizer/auth/` and the PDF under `.cvoptimizer/output/`. Keep both local. If the live command reports an authorization, matching, or output error, record that result and investigate before marking T15 complete.
