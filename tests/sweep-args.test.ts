import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildSweepArgs } from "../src/lib/server/sweep-args";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function scaffold() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-sweep-"));
  dirs.push(parent);
  const repo = path.join(parent, "repo");
  const runs = path.join(parent, "runs");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
  fs.mkdirSync(runs);
  const engine = path.join(parent, "engine");
  fs.mkdirSync(engine);
  fs.writeFileSync(path.join(engine, "bugsweep.mjs"), "");
  fs.writeFileSync(path.join(engine, "sweep-all.mjs"), "");
  return { repo, runs, engine };
}

describe("buildSweepArgs", () => {
  it("builds a jailed single-repo command and refuses output inside the repo", () => {
    const { repo, runs, engine } = scaffold();
    const args = buildSweepArgs({
      mode: "repo",
      endpoint: "http://127.0.0.1:8000/v1/",
      model: "demo-model",
      target: repo,
      skipDirs: ["dist", "vendor"],
      maxBytes: 48000,
      verify: false,
      doubleCheck: false,
      runsDir: runs,
      engineDir: engine,
    });
    expect(args).toContain("--no-verify");
    expect(args).toContain("--no-double-check");
    expect(args).toContain("--skip-dir");
    expect(args.at(-1)).toBe("vendor");
    expect(args[args.indexOf("--out") + 1].startsWith(runs)).toBe(true);
    expect(args[args.indexOf("--endpoint") + 1]).toBe("http://127.0.0.1:8000/v1");

    const inside = path.join(repo, "runs");
    fs.mkdirSync(inside);
    expect(() =>
      buildSweepArgs({
        mode: "repo",
        endpoint: "http://127.0.0.1:9/v1",
        model: "demo-model",
        target: repo,
        skipDirs: [],
        maxBytes: 24000,
        verify: true,
        doubleCheck: true,
        runsDir: inside,
        engineDir: engine,
      }),
    ).toThrow(/inside the scanned repo/);

    expect(() =>
      buildSweepArgs({
        mode: "repo",
        endpoint: "javascript:alert(1)",
        model: "demo-model",
        target: repo,
        skipDirs: [],
        maxBytes: 24000,
        verify: true,
        doubleCheck: true,
        runsDir: runs,
        engineDir: engine,
      }),
    ).toThrow(/http/);

    expect(() =>
      buildSweepArgs({
        mode: "workspace",
        endpoint: "http://127.0.0.1:9/v1",
        model: "demo-model",
        target: path.dirname(repo),
        skipDirs: ["../etc"],
        maxBytes: 48000,
        verify: true,
        doubleCheck: true,
        runsDir: runs,
        engineDir: engine,
      }),
    ).toThrow(/skip folder/i);
  });
});
