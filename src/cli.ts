#!/usr/bin/env node
import { basename } from "node:path";
import { Command } from "commander";
import { execa } from "execa";
import { branches } from "./checks/branches/index.js";
import { ci } from "./checks/ci/index.js";
import { history } from "./checks/history/index.js";
import { readmeGroup } from "./checks/readme/index.js";
import { secrets } from "./checks/secrets/index.js";
import { currentBranch, defaultBranch } from "./git.js";
import { githubRemote, setLocalOnly } from "./github.js";
import { exitCode, run } from "./runner.js";

const program = new Command();

program
  .name("repo-ready")
  .description("Check if your GitHub repo is ready to share.")
  .option("--local", "local checks only: no GitHub token, no network")
  .option("--json", "print the results as JSON, for scripts and AI agents")
  .option("--ci", "exit with code 1 when a check fails, for CI pipelines")
  .action(async (options: { local?: boolean; json?: boolean; ci?: boolean }) => {
    if (options.local) setLocalOnly();

    const git = await execa("git", ["rev-parse", "--is-inside-work-tree"], { reject: false });
    if (git.failed) {
      console.error("repo-ready: not inside a git repository (or git is not installed). Run it in your project folder.");
      process.exitCode = 2; // 2: repo-ready could not run. 1 is kept for failed checks (--ci).
      return;
    }

    // Header: the repo name only (no owner), or the folder name when origin is not on GitHub.
    const remote = await githubRemote();
    const top = await execa("git", ["rev-parse", "--show-toplevel"]);
    const repo = remote?.repo ?? basename(top.stdout);

    // File checks read the checked-out branch, so say which one, and whether it is the one
    // visitors see on GitHub.
    const branch = await currentBranch();
    const main = await defaultBranch();
    const note = main && branch !== main ? `checked ${branch}, not ${main}. Run on ${main} to see what visitors see` : undefined;

    // Report sections, in print order. Each lives in its own folder under src/checks/.
    const results = await run([branches, ci, history, secrets, readmeGroup], { repo, branch, defaultBranch: main, note }, { json: options.json ?? false });
    if (options.ci) process.exitCode = exitCode(results);
  });

await program.parseAsync();
