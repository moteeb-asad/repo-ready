import { describe, expect, it } from "vitest";
import { exitCode, jsonReport } from "./runner.js";

const header = { repo: "my-app", branch: "feat/x", defaultBranch: "main", note: "checked feat/x, not main" };

describe("jsonReport", () => {
  it("lists every result with its group, in order, and counts them", () => {
    const report = jsonReport(header, [
      {
        name: "Branches",
        results: [{ id: "branch-protection", label: "main", status: "fail", message: "not protected", hint: "Add a ruleset" }],
      },
      {
        name: "Secrets",
        results: [
          { id: "env-tracked", status: "pass", message: "no .env file is tracked" },
          { id: "push-protection", status: "warn", message: "push protection is off" },
        ],
      },
    ]);

    expect(report).toEqual({
      repo: "my-app",
      branch: "feat/x",
      defaultBranch: "main",
      note: "checked feat/x, not main",
      results: [
        { group: "Branches", id: "branch-protection", label: "main", status: "fail", message: "not protected", hint: "Add a ruleset" },
        { group: "Secrets", id: "env-tracked", label: undefined, status: "pass", message: "no .env file is tracked", hint: undefined },
        { group: "Secrets", id: "push-protection", label: undefined, status: "warn", message: "push protection is off", hint: undefined },
      ],
      summary: { problems: 1, warnings: 1, passed: 1 },
    });
  });

  it("leaves out fix functions and empty fields in the JSON text", () => {
    const fix = async () => {};
    const text = JSON.stringify(
      jsonReport({ ...header, note: undefined }, [{ name: "CI", results: [{ id: "ci-on-pr", status: "fail", message: "no workflow", fix }] }]),
    );
    expect(JSON.parse(text)).toEqual({
      repo: "my-app",
      branch: "feat/x",
      defaultBranch: "main",
      results: [{ group: "CI", id: "ci-on-pr", status: "fail", message: "no workflow" }],
      summary: { problems: 1, warnings: 0, passed: 0 },
    });
  });
});

describe("exitCode", () => {
  it("is 0 when every check passes or warns", () => {
    expect(exitCode([])).toBe(0);
    expect(
      exitCode([
        { id: "env-tracked", status: "pass", message: "no .env file is tracked" },
        { id: "push-protection", status: "warn", message: "push protection is off" },
      ]),
    ).toBe(0);
  });

  it("is 1 when a check fails", () => {
    expect(
      exitCode([
        { id: "env-tracked", status: "pass", message: "no .env file is tracked" },
        { id: "branch-protection", status: "fail", message: "not protected" },
      ]),
    ).toBe(1);
  });
});
