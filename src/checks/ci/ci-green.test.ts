import { describe, expect, it } from "vitest";
import { type CheckRun, judgeCiGreen } from "./ci-green.js";

const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const run = (name: string, conclusion: string | null, status = "completed"): CheckRun => ({ name, status, conclusion });

describe("judgeCiGreen", () => {
  it("passes when every run succeeded", () => {
    expect(judgeCiGreen("main", SHA, [run("check", "success"), run("CodeQL", "success")])).toEqual({
      id: "ci-green",
      status: "pass",
      message: "2 checks passed on main (a1b2c3d)",
    });
  });

  it("counts skipped and neutral runs as passed", () => {
    expect(judgeCiGreen("main", SHA, [run("check", "success"), run("deploy", "skipped"), run("lint", "neutral")])).toMatchObject({
      status: "pass",
      message: "3 checks passed on main (a1b2c3d)",
    });
  });

  it("fails and names the runs that failed, timed out or were cancelled", () => {
    const result = judgeCiGreen("main", SHA, [
      run("check", "failure"),
      run("e2e", "timed_out"),
      run("build", "success"),
      run("deploy", "cancelled"),
    ]);
    expect(result).toEqual({
      id: "ci-green",
      status: "fail",
      message: "failing on main (a1b2c3d): check, e2e, deploy",
      hint: "Open the failed run on GitHub and fix it before sharing the repo",
    });
  });

  it("shortens a long list of failed runs", () => {
    const runs = ["a", "b", "c", "d", "e"].map((name) => run(name, "failure"));
    expect(judgeCiGreen("main", SHA, runs).message).toBe("failing on main (a1b2c3d): a, b, c and 2 more");
  });

  it("warns while runs are still going or waiting for approval", () => {
    const result = judgeCiGreen("main", SHA, [run("check", null, "in_progress"), run("deploy", "action_required"), run("lint", "success")]);
    expect(result).toMatchObject({ status: "warn", message: "still running on main (a1b2c3d): check, deploy" });
  });

  it("a failure wins over runs still going", () => {
    expect(judgeCiGreen("main", SHA, [run("check", "failure"), run("e2e", null, "queued")]).status).toBe("fail");
  });

  it("warns when no CI ran on the latest commit", () => {
    expect(judgeCiGreen("develop", SHA, [])).toEqual({
      id: "ci-green",
      status: "warn",
      message: "no CI ran on the latest commit on develop (a1b2c3d)",
      hint: "Add a workflow that runs on push to develop, so every commit there is tested",
    });
  });
});
