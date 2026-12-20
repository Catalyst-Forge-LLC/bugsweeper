import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadRuns } from "../src/lib/server/runs";

const dirs: string[] = [];

function tempRuns(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-runs-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("loadRuns", () => {
  it("reads summary.json, file results, sweep state, and SUMMARY.md", () => {
    const runs = tempRuns();
    const repo = path.join(runs, "ollanet");
    fs.mkdirSync(path.join(repo, "files"), { recursive: true });
    fs.copyFileSync(path.resolve("tests/fixtures/sample-summary.json"), path.join(repo, "summary.json"));
    fs.copyFileSync(path.resolve("tests/fixtures/sample-file-result.json"), path.join(repo, "files", "src__bench.ts.json"));
    fs.writeFileSync(path.join(repo, "files", "broken.json"), "{");
    fs.writeFileSync(path.join(runs, ".not-a-repo"), "skip");
    fs.mkdirSync(path.join(runs, ".hidden"));
    fs.writeFileSync(
      path.join(runs, "SUMMARY.md"),
      "# Overnight bug sweep\n\n- Status: **running — pass 1 — ollanet**\n",
    );
    fs.writeFileSync(
      path.join(runs, "sweep-state.json"),
      JSON.stringify({ started_at: "2026-12-12T04:00:00.000Z", repos: { ollanet: { elapsed_ms: 4980000, status: "running pass 1" }, queuedrepo: { elapsed_ms: 0, status: "queued" } } }),
    );
    fs.writeFileSync(
      path.join(runs, ".bugsweeper-triage.json"),
      JSON.stringify({
        version: 1,
        items: {},
      }),
    );

    const loaded = loadRuns(runs, { fresh: true });
    const ollanet = loaded.repos.find((item) => item.name === "ollanet");
    expect(loaded.statusText).toBe("running — pass 1 — ollanet");
    expect(loaded.active).toBe(true);
    expect(ollanet?.confirmed).toEqual({ high: 0, medium: 14, low: 7 });
    expect(ollanet?.eligible).toBe(36);
    expect(ollanet?.scannedOk).toBe(36);
    expect(ollanet?.elapsedMs).toBe(4980000);
    expect(ollanet?.repoRoot).toBe("/path/to/workspace/ollanet");
    expect(loaded.repos.map((item) => item.name)).toContain("queuedrepo");
    expect(loaded.metrics.reposQueued).toBe(1);
    expect(loaded.metrics.confirmed.medium).toBe(14);

    const confirmed = loaded.findings.find((item) => item.title.startsWith("checkDenom"));
    expect(confirmed?.verdict).toBe("confirmed");
    expect(confirmed?.severity).toBe("medium");
    expect(confirmed?.verification?.second_opinion?.verdict).toBe("confirmed");
    expect(confirmed?.verification?.evidence_files).toEqual(["src/bench.ts"]);
    expect(loaded.findings.some((item) => item.confidence < 0.65 && item.verdict === "unverified")).toBe(true);
    expect(loaded.findings.some((item) => item.title === "")).toBe(false);
  });
});
