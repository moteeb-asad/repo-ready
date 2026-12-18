import { apiSkipReason, ghToken, githubClient, githubRemote, noToken } from "../../github.js";
import type { Result } from "../../types.js";

const ID = "ci-green";
const FAILED = new Set(["failure", "timed_out", "cancelled", "startup_failure"]);
const PASSED = new Set(["success", "neutral", "skipped"]);

export type CheckRun = { name: string; status: string; conclusion: string | null; startedAt: string | null };

// A workflow can run more than once on the same commit (scheduled CodeQL, a manual run), and
// GitHub keeps every run. Only the newest run of each check counts. Not started yet = newest.
export function latestRuns(runs: CheckRun[]): CheckRun[] {
  const latest = new Map<string, CheckRun>();
  for (const run of runs) {
    const kept = latest.get(run.name);
    if (!kept || (kept.startedAt !== null && (run.startedAt === null || run.startedAt > kept.startedAt))) latest.set(run.name, run);
  }
  return [...latest.values()];
}

// "build, lint and 2 more"
function names(runs: CheckRun[]): string {
  const shown = runs.slice(0, 3).map((r) => r.name).join(", ");
  return runs.length > 3 ? `${shown} and ${runs.length - 3} more` : shown;
}

// The check runs on the default branch's latest commit.
export function judgeCiGreen(branch: string, sha: string, allRuns: CheckRun[]): Result {
  const runs = latestRuns(allRuns);
  const commit = `${branch} (${sha.slice(0, 7)})`;
  const failed = runs.filter((r) => r.status === "completed" && FAILED.has(r.conclusion ?? ""));
  // Still running, queued, or waiting for approval (action_required).
  const pending = runs.filter((r) => !failed.includes(r) && !(r.status === "completed" && PASSED.has(r.conclusion ?? "")));

  if (failed.length > 0) {
    return {
      id: ID,
      status: "fail",
      message: `failing on ${commit}: ${names(failed)}`,
      hint: "Open the failed run on GitHub and fix it before sharing the repo",
    };
  }
  if (pending.length > 0) {
    return { id: ID, status: "warn", message: `still running on ${commit}: ${names(pending)}`, hint: "Run repo-ready again when CI finishes" };
  }
  if (runs.length === 0) {
    return {
      id: ID,
      status: "warn",
      message: `no CI ran on the latest commit on ${commit}`,
      hint: `Add a workflow that runs on push to ${branch}, so every commit there is tested`,
    };
  }
  return { id: ID, status: "pass", message: `${runs.length} ${runs.length === 1 ? "check" : "checks"} passed on ${commit}` };
}

function skipped(reason: string, hint?: string): Result {
  const result: Result = { id: ID, status: "warn", message: `skipped: ${reason}` };
  if (hint) result.hint = hint;
  return result;
}

export async function ciGreen(): Promise<Result> {
  const remote = await githubRemote();
  if (!remote) return skipped("origin is not a GitHub repo");

  const token = await ghToken();
  if (!token) return skipped(...noToken());

  const octokit = githubClient(token);
  try {
    const { data: repo } = await octokit.rest.repos.get(remote);
    const { data: branch } = await octokit.rest.repos.getBranch({ ...remote, branch: repo.default_branch });
    const sha = branch.commit.sha;
    // 100 is far more check runs than a commit has, even with repeated scheduled runs.
    const { data } = await octokit.rest.checks.listForRef({ ...remote, ref: sha, per_page: 100 });
    const runs = data.check_runs.map((r) => ({ name: r.name, status: r.status, conclusion: r.conclusion, startedAt: r.started_at ?? null }));
    return judgeCiGreen(repo.default_branch, sha, runs);
  } catch (error) {
    // An empty repo has no default branch to read yet.
    if (/Branch not found/i.test(String((error as Error)?.message))) return { id: ID, status: "pass", message: "no commits yet" };
    return skipped(apiSkipReason(error, remote));
  }
}
