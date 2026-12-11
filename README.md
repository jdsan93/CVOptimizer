# CVOptimizer

CVOptimizer is a command-line tool that tailors a résumé to a job posting. It uses one model request to select relevant evidence from your career profile, then generates a PDF locally with selectable text. It aims for one page and uses up to two when the relevant evidence needs more room.

## Support CVOptimizer

If CVOptimizer helped with your job search, you can [leave a one-time tip on Ko-fi](https://ko-fi.com/jdash42).

**En Colombia 🇨🇴** · Abre Bre-B en tu app bancaria y pega esta llave para enviar un aporte a Davivienda: `jdsan93@hotmail.com`.

## Requirements

- Node.js **22.18.0 or newer** and npm. Install Node.js for your operating system and processor. [Node.js downloads](https://nodejs.org/en/download)
- A browser, internet access, and a ChatGPT account eligible to authorize plan usage. The first run opens your browser for approval.
- A local copy of this repository. Run the commands below from the `CVOptimizer` folder containing `package.json`.

## First run with sample data

### Native Windows (PowerShell)

Keep the project on a local NTFS drive, such as `C:`, because the CLI uses hard links when saving files. [Windows hard links](https://learn.microsoft.com/en-us/windows/win32/fileio/hard-links-and-junctions)

```powershell
npm.cmd ci
npm.cmd run verify:live
```

### macOS, Linux, or WSL2

On macOS, use Terminal with Node.js installed for Apple Silicon or Intel. On WSL2, install Node.js inside the Linux distribution and keep the project in your Linux home directory (for example, `~/CVOptimizer`) so the CLI can set owner-only permissions on its credential files. Browser sign-in from WSL2 uses Windows interop and localhost forwarding. [WSL file permissions](https://learn.microsoft.com/en-us/windows/wsl/file-permissions) · [WSL networking](https://learn.microsoft.com/en-us/windows/wsl/networking)

```sh
npm ci
npm run verify:live
```

`verify:live` builds the CLI and makes a real model request using the included fictional profile and posting. Approve CVOptimizer in your browser when prompted, then return to the terminal. A successful run prints the full path to the PDF under `.cvoptimizer/output/`. Open it to confirm it shows the fictional name **Morgan Example**.

## Generate your own résumé

If you skipped the sample, install dependencies with the `ci` command above, then build the CLI with `npm run build` in Terminal or `npm.cmd run build` in PowerShell.

1. Create `.cvoptimizer/` if needed. Copy the [example career profile](tests/fixtures/career-profile.example.json) to `.cvoptimizer/career-profile.json` and replace the fictional entries with your own skills, work experience, projects, education, and supporting facts. Keep IDs unique and update matching `skillIds` and `roleIds` references when you rename an ID.
2. Save the full job posting as `.cvoptimizer/posting.txt`. Save both inputs as UTF-8 without a byte order mark (BOM).
3. From the project folder, run this command in PowerShell or Terminal.

   ```sh
   node dist/cli.js generate .cvoptimizer/posting.txt
   ```

To use different paths, pass the posting path and add `--profile`.

```sh
node dist/cli.js generate "path/to/job posting.txt" --profile "path/to/career profile.json"
```

Review the PDF at the path printed in the terminal. For each new application, reuse your career profile and pass the new posting. Run the build command again after updating the source.

## Local files and privacy

The CLI sends the full posting and career evidence to the model for matching. Put your contact details in `localContact` so the CLI can add them to the PDF locally, and list any additional private phrases to redact from the career evidence in `localOnly`. Keep private details out of the posting text itself.

Keep your profile, saved sign-in under `.cvoptimizer/auth/`, and PDFs under `.cvoptimizer/output/` private. Git ignores the `.cvoptimizer/` directory.

## Automated checks

Run `npm test` and `npm run typecheck` from the project folder. In PowerShell, use `npm.cmd test` and `npm.cmd run typecheck`. These checks use fictional data and run without signing in to ChatGPT.
