import pc from "picocolors";
import type { Group, Result } from "./types.js";

const icons = {
  pass: pc.green("✓"),
  warn: pc.yellow("!"),
  fail: pc.red("✗"),
};

// note: printed under the title, not counted as a warning.
export type Header = { repo: string; branch: string; defaultBranch: string | undefined; note: string | undefined };

type GroupResults = { name: string; results: Result[] };

// The report for scripts and AI agents (--json). `fix` is a function, so it is left out.
export function jsonReport(header: Header, grouped: GroupResults[]) {
  const results = grouped.flatMap((group) =>
    group.results.map(({ id, label, status, message, hint }) => ({ group: group.name, id, label, status, message, hint })),
  );
  return {
    repo: header.repo,
    branch: header.branch,
    defaultBranch: header.defaultBranch,
    note: header.note,
    results,
    summary: {
      problems: results.filter((r) => r.status === "fail").length,
      warnings: results.filter((r) => r.status === "warn").length,
      passed: results.filter((r) => r.status === "pass").length,
    },
  };
}

// --ci: exit code 1 when a check fails. Warnings never fail the run.
export function exitCode(results: Result[]): 0 | 1 {
  return results.some((result) => result.status === "fail") ? 1 : 0;
}

function printReport(header: Header, grouped: GroupResults[]): void {
  console.log(`${pc.bold("check-repo-ready")}  ${header.repo} (${header.branch})`);
  if (header.note) console.log(pc.yellow(`→ ${header.note}`));

  const hintIndent = " ".repeat(27); // lines the hint up under the message
  for (const group of grouped) {
    console.log(`\n${pc.bold(group.name)}`);
    let lastHint: string | undefined;

    for (const result of group.results) {
      console.log(`  ${icons[result.status]} ${(result.label ?? result.id).padEnd(20)}   ${result.message}`);

      // A hint shared by consecutive lines prints once.
      if (result.status !== "pass" && result.hint && result.hint !== lastHint) {
        console.log(pc.dim(`${hintIndent}→ ${result.hint}`));
      }
      lastHint = result.hint;
    }
  }

  const { problems, warnings } = jsonReport(header, grouped).summary;
  console.log(`\n${problems} problem${problems === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}`);
}

export async function run(groups: Group[], header: Header, { json = false } = {}): Promise<Result[]> {
  // Run every check at once, then print in group order.
  const grouped = await Promise.all(
    groups.map(async (group) => ({
      name: group.name,
      results: (await Promise.all(group.checks.map((check) => check()))).flat(),
    })),
  );

  // With --json, stdout holds the JSON and nothing else.
  if (json) console.log(JSON.stringify(jsonReport(header, grouped), null, 2));
  else printReport(header, grouped);

  return grouped.flatMap((group) => group.results);
}
