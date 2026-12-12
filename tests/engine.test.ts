import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("bundled engine", () => {
  it("dry-runs a repo and plans a workspace without writing inside it", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-engine-"));
    dirs.push(parent);
    const repo = path.join(parent, "widget");
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "app.ts"), "export const n = 1;\n");
    fs.writeFileSync(path.join(repo, "src", "app.test.ts"), "export const t = 1;\n");
    execFileSync("git", ["init"], { cwd: repo });
    execFileSync("git", ["add", "."], { cwd: repo });

    const bugsweep = path.resolve("engine/bugsweep.mjs");
    const out = execFileSync(
      process.execPath,
      [bugsweep, repo, "--endpoint", "http://127.0.0.1:9/v1", "--model", "test", "--dry-run"],
      { encoding: "utf8" },
    );
    const summary = JSON.parse(out.trim().split("\n").pop() ?? "{}") as { eligible: number };
    expect(summary.eligible).toBe(1);

    const skipped = execFileSync(
      process.execPath,
      [bugsweep, repo, "--endpoint", "http://127.0.0.1:9/v1", "--model", "test", "--dry-run", "--skip-dir", "src"],
      { encoding: "utf8" },
    );
    expect(JSON.parse(skipped.trim().split("\n").pop() ?? "{}")).toMatchObject({ eligible: 0 });

    const plan = execFileSync(
      process.execPath,
      [
        path.resolve("engine/sweep-all.mjs"),
        "--workspace",
        parent,
        "--endpoint",
        "http://127.0.0.1:9/v1",
        "--model",
        "test",
        "--plan",
        "--runs",
        path.join(parent, "runs"),
      ],
      { encoding: "utf8" },
    );
    expect(plan).toContain("widget");
    expect(plan).toContain("1 files");
    expect(fs.existsSync(path.join(repo, "BUG_SWEEP.md"))).toBe(false);
  });
});
