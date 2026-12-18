# repo-ready

[![npm version](https://img.shields.io/npm/v/check-repo-ready)](https://www.npmjs.com/package/check-repo-ready)
[![CI](https://github.com/moteeb-asad/repo-ready/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/moteeb-asad/repo-ready/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/node/v/check-repo-ready)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Check if your GitHub repo is ready to share: protected branches, CI on pull requests,
no leaked `.env` files, and a README that explains how to run the project.

**repo-ready only reads. It never changes your repo.**

> Early release (0.x). Checks and output may change between versions.

## The problem it solves

AI tools make it easy to build an app that works. They don't keep the repo healthy, and the
repo is what other people look at: a recruiter, a reviewer, someone who wants to contribute.
Many repos shared today look like this:

- one branch, `main`, with every change pushed straight to it and no pull requests
- no CI, so nothing checks a change before it lands
- commits called "update", "fix" or "changes"
- API keys in a committed `.env`, in docs or `.env.example` an AI agent wrote, or in an old
  commit that was "deleted" but is still in the history
- local AI agent files committed, such as `.claude/settings.local.json`, which can hold
  approved commands with secrets in them
- no README, or the default one, with no way to run the project

Nothing tells you about any of this until someone else notices. Leaked keys are found by bots
within minutes of a push.

repo-ready checks all of it with one command and tells you what is missing and how to fix it.
It reads your local git history and your GitHub settings, and changes nothing.

## Quick start

Run it inside your project folder:

```bash
npx check-repo-ready
```

```
check-repo-ready  repo-ready (main)

Branches
  ✓ main                   pull request and passing CI required
  ✓ develop                pull request and passing CI required

CI
  ✓ ci-on-pr               .github/workflows/ci.yml
  ✓ ci-green               4 checks passed on main (2181ab8)

History
  ✓ commit-messages        all 43 recent commits say what changed
  ✓ direct-pushes          all 7 commits on main since the first pull request came through pull requests (2 direct pushes before that)

Secrets
  ✓ env-tracked            no .env file is tracked
  ✓ env-in-history         no .env file in git history
  ✓ agent-files            no local AI agent files tracked
  ✓ secrets-in-code        no secrets in tracked files
  ✓ secrets-in-history     no secrets in git history
  ✓ secrets-logged         no secrets written to logs
  ✓ env-example            not needed: the code reads no project env variables
  ✓ push-protection        secret scanning and push protection are on

README
  ✓ readme                 README.md has setup or run steps

0 problems, 0 warnings
```

`✓` passed, `!` warning, `✗` problem. Each warning and problem has a `→` line that says what to do.

The file checks read the branch you have checked out (shown in the header). On any other branch
than the default one, the report says so: run it on the default branch to see what visitors see.

**Not sure you trust it yet?** Start with `--local`. It reads no GitHub token, makes no network
call, skips the four GitHub checks and runs all the others:

```bash
npx check-repo-ready --local
```

Run it without `--local` for the full report.

**For scripts and AI agents**, `--json` prints the same results as JSON, and nothing else:

```bash
npx check-repo-ready --json
```

```json
{
  "repo": "my-project",
  "branch": "main",
  "defaultBranch": "main",
  "results": [
    { "group": "Secrets", "id": "env-tracked", "status": "fail", "message": "tracked by git: .env", "hint": "..." }
  ],
  "summary": { "problems": 1, "warnings": 0, "passed": 14 }
}
```

**In CI**, `--ci` exits with `1` when a check fails, so the pipeline fails too. Warnings never fail
the run. See [Exit codes](#exit-codes) for a GitHub Actions example.

```bash
npx check-repo-ready --ci
```

## Installation

**Run without installing.** npx downloads the package once and caches it:

```bash
npx check-repo-ready
npx check-repo-ready@latest   # make sure you get the newest version
```

**Install globally** to get the short `repo-ready` command:

```bash
npm install -g check-repo-ready
repo-ready
```

Update with `npm update -g check-repo-ready`, remove with `npm uninstall -g check-repo-ready`.

> The npm package is `check-repo-ready`. The command it installs is `repo-ready`.
> `npx repo-ready` does not work: there is no npm package with that name.

### Requirements

- Node.js 22.12 or newer
- git
- For the `branch-protection`, `ci-green`, `direct-pushes` and `push-protection` checks only, a GitHub token from one of:
  - the [GitHub CLI](https://cli.github.com), logged in with `gh auth login`
  - a `GH_TOKEN` or `GITHUB_TOKEN` environment variable (GitHub Actions sets `GITHUB_TOKEN`)

  Without a token, that check is skipped and the others still run.

  To try it without any GitHub access, run `npx check-repo-ready --local`: it reads no token,
  makes no network call, skips those four checks and runs all the others.

## Checks

| Check | Passes when | Otherwise |
|---|---|---|
| `branch-protection` | The default branch, and `develop` if it exists, require a pull request and passing CI before a change is merged. The report shows one line per branch. | Warns if a pull request is required but CI is not. Fails if the branch is not protected. Warns instead of failing on a private repo, because protection there needs a paid GitHub plan. |
| `ci-on-pr` | A workflow in `.github/workflows/` runs on `pull_request`. | Fails. |
| `ci-green` | Every check on the latest commit of the default branch on GitHub passed (skipped and neutral count as passed). | Fails and names the checks that failed, timed out or were cancelled. Warns while checks are still running, or when no CI ran on that commit. |
| `commit-messages` | The last 50 commits (merges excluded) say what changed. Vague: one word (`update`, `wip`), only generic words (`minor changes`, `fix bug`), or GitHub's web editor default (`Update index.html`, `Add files via upload`). Conventional Commits prefixes are fine; the text after them is judged. The first commit (`init`, `Initial commit`) is fine. | Warns when 20% or more are vague, fails at 50%, and quotes up to 3. A single vague commit is ignored. |
| `direct-pushes` | The last 30 commits that landed on the default branch on GitHub came through pull requests (merge, squash or rebase). Only commits since the first pull request count, so direct pushes while setting up a repo don't. Commits inside a merged branch are not counted. | Warns when 20% or more were pushed directly, fails at 50%, and says when the latest one was. A single direct push is ignored. Skipped without a GitHub token. |
| `env-tracked` | No `.env` or `.env.*` file is tracked by git. `.env.example` is allowed. | Fails and lists the files. |
| `env-in-history` | No commit on any branch ever added a `.env` file, even one deleted later. | Fails and lists the file, commit and date. Skipped with a warning in a shallow clone (`actions/checkout` without `fetch-depth: 0`), where older commits are not on the machine. |
| `agent-files` | No local AI agent file is tracked or in history: `.claude/settings.local.json` (Claude Code saves approved commands there, secrets included) and `CLAUDE.local.md`. If the repo uses Claude Code, its own `.gitignore` ignores `.claude/settings.local.json`; a global ignore only protects one machine. | Fails when one is tracked or was ever committed. Warns when only a global ignore protects it. |
| `secrets-in-code` | No tracked file contains a secret: API keys in a well-known format (OpenAI, Anthropic, AWS, GitHub, Slack, Stripe live, Google, Supabase, SendGrid, npm, Hugging Face, Groq, Resend, Azure Storage, Azure AD client secrets), a `PRIVATE KEY` block, a database URL with a real password, a Supabase service-role key, or a secret passed to a command (`PGPASSWORD=…`, `MYSQL_PWD=…`, `mysql -p…`, `Authorization: Bearer …`), as AI agents save in approved commands. Placeholders, `localhost` URLs, variables like `$DB_PASSWORD`, the Azurite emulator account, the public Supabase `anon` key, patches, minified and vendored files are ignored. `.env.example` (and `.sample`, `.template`) is checked too: it is shared with everyone, so a real key there fails, while placeholders and empty values pass. | Fails and lists the file, line and type, also for keys in docs (`.md`, `.mdx`, `.txt`, `docs/`): AI agents copy real values into setup notes and reports. A key in a test file is a warning, because those are usually fakes, and so is a `PRIVATE KEY` header in docs. Also warns when a variable named like a secret (`JWT_SECRET`, `password`, `apiKey`) is set to a literal value, outside tests, docs and `.env.example`. The value is never shown. |
| `secrets-in-history` | No commit on any branch ever added a secret in a well-known format (the same key formats, `PRIVATE KEY` blocks, database URLs and Supabase service-role keys as `secrets-in-code`), even if a later commit deleted it. Keys still in today's files are left to `secrets-in-code`, and `.env` files to `env-in-history`. | Fails and lists the file, type, commit and age: a deleted key is still readable by anyone who clones the repo, so it must be rotated. A key in a test file is a warning. The value is never shown. Skipped with a warning in a shallow clone (`actions/checkout` without `fetch-depth: 0`) or a partial clone, where the old commits or their contents are not on the machine, and if the history takes more than 20 seconds to scan. |
| `secrets-logged` | No log call (`console.*`, `print`, `logger.*`, `logging.*`) prints a secret env variable (`process.env.JWT_SECRET`, `os.getenv("DB_PASSWORD")`) or a variable named like a secret (`token`, `user.password`, `apiKey`). Logging whether it is set (`Boolean(...)`, `!!x`, `.length`) is fine. Test files are skipped. | Warns and lists the file and line. |
| `env-example` | A `.env.example` is tracked anywhere in the repo, or the code needs no project env variables. Runtime ones like `PORT` and `NODE_ENV` don't count, and neither do reads with a default (`process.env.X \|\| "3000"`, `os.getenv("X", "info")`). In Python, a bare `os.environ.get("X")` counts only for names like `API_KEY` or `DATABASE_URL`; `os.environ["X"]` always counts. | Warns and names the variables the code reads, e.g. `JWT_SECRET, MONGODB_URI`. |
| `push-protection` | GitHub secret scanning and push protection are on, so a key in a push is blocked before it becomes public. | Warns when either is off, with the setting to change. On a private repo without GitHub Advanced Security, suggests a scanner like gitleaks in CI. Only repo admins can see the setting; for others it is skipped. Needs a GitHub token. |
| `readme` | A README at the repo root shows how to install or run the project, for example `npm install` or `docker compose up`, and is not an untouched generator README (Vite, Create React App, Next.js, Expo, Angular, SvelteKit). | Fails. |

Branches with classic branch protection pass without their settings being checked, because
reading those settings needs admin access.

## Security

- repo-ready reads your files only on your machine. It never prints, saves or sends a secret:
  it shows the file, line and kind of key, never the key.
- It changes nothing, downloads nothing, runs none of your code, and has no tracking.
- It only talks to `api.github.com`, read-only, for `branch-protection`, `ci-green`, `direct-pushes` and `push-protection`. With `--local` it
  makes no network call at all.
  Your GitHub token is never printed or stored.
- It never rewrites git history. If a key was committed, **rotate it**: removing it from
  history does not make a leaked key safe again.

Details, and how to report a vulnerability: [SECURITY.md](SECURITY.md).

## Exit codes

| Code | Meaning |
|---|---|
| `0` | The checks ran. Without `--ci`, problems are shown in the report, not in the exit code. |
| `1` | With `--ci`: at least one check failed. Warnings never fail the run. |
| `2` | repo-ready could not run: not inside a git repository, or git is not installed. |

To fail a GitHub Actions run when a check fails:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0 # the history checks need the full history
- run: npx check-repo-ready --ci
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

## Roadmap

- `repo-ready explain <check>`: what a problem means and how to fix it
- `--fix`: fix what can be fixed (a ruleset, a CI workflow, `.env.example`), always through a
  pull request and only after asking
- An agent skill, so Claude Code or Cursor can run the checks and fix them with you
- A GitHub Action that comments the report on every pull request

## Comparison

[gh-repo-health](https://github.com/itxashancode/gh-repo-health) and
[repolinter](https://github.com/todogroup/repolinter) check community files such as LICENSE,
CONTRIBUTING and CODE_OF_CONDUCT. repo-ready checks how the repo is maintained: branch
protection, CI, secrets and history.

## Background

repo-ready started from a blog post:
[Keep your repo healthy when AI writes the code](https://moteebasad.dev/blog/keep-your-repo-healthy-when-ai-writes-the-code).

## Contributing

Issues and pull requests are welcome.

```bash
git clone https://github.com/moteeb-asad/repo-ready.git
cd repo-ready
npm install
npm test
npm run build
npm link        # makes your local build available as `repo-ready`
git config core.hooksPath .githooks   # runs typecheck, tests and build before each push
```

- Branch from `develop` and open the pull request into `develop`.
- Use [Conventional Commits](https://www.conventionalcommits.org): `feat(checks): add ci-green check`.
- Each check is one file in its report section's folder (`src/checks/secrets/`, ...), with a test
  file next to it that covers the failure case. Add it to that folder's `index.ts`.
- Design decisions are recorded in [`docs/decisions/`](docs/decisions).

## License

[MIT](LICENSE)
