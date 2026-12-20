import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadRuns } from "../src/lib/server/runs";
import { readTriage, setTriage, triagePath } from "../src/lib/server/triage";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("triage sidecar", () => {
  it("persists status and note without touching sweep files", () => {
    const runs = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-triage-"));
    dirs.push(runs);
    const repo = path.join(runs, "ollanet", "files");
    fs.mkdirSync(repo, { recursive: true });
    const sweepFile = path.join(repo, "src__app.ts.json");
    const body = JSON.stringify({ file: "src/app.ts", findings: [] });
    fs.writeFileSync(sweepFile, body);
    const before = crypto.createHash("sha1").update(fs.readFileSync(sweepFile)).digest("hex");

    const id = "ab12cd34ef56ab78";
    const entry = setTriage(runs, id, "false-positive", "guard is intentional");
    expect(entry.status).toBe("false-positive");
    expect(readTriage(runs).items[id]?.note).toBe("guard is intentional");
    expect(triagePath(runs).endsWith(`${path.sep}.bugsweeper-triage.json`)).toBe(true);
    expect(fs.existsSync(triagePath(runs) + ".tmp")).toBe(false);
    expect(crypto.createHash("sha1").update(fs.readFileSync(sweepFile)).digest("hex")).toBe(before);

    fs.writeFileSync(path.join(runs, "ollanet", "summary.json"), JSON.stringify({
      repo: "ollanet",
      repoRoot: "/path/to/nowhere",
      eligible: 1,
      scanned_ok: 1,
      pending: 0,
      confirmed: { high: 0, medium: 0, low: 0 },
      uncertain: 0,
      rejected: 0,
      unverified: 0,
    }));
    fs.writeFileSync(sweepFile, JSON.stringify({
      file: "src/app.ts",
      findings: [{ severity: "low", category: "logic", lines: "4", title: "sample", mechanism: "x", confidence: 0.8, verification: { verdict: "confirmed", verified_severity: "low", reason: "r", trigger: "t", evidence_files: [] } }],
    }));
    const loaded = loadRuns(runs, { fresh: true });
    const finding = loaded.findings[0];
    expect(finding).toBeTruthy();
    setTriage(runs, finding.id, "wontfix", "accepted");
    const again = loadRuns(runs, { fresh: true });
    expect(again.findings[0]?.triage).toEqual({ status: "wontfix", note: "accepted" });
    expect(JSON.parse(fs.readFileSync(sweepFile, "utf8")).findings[0].title).toBe("sample");
  });

  it("rejects unknown status and unsafe ids", () => {
    const runs = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-triage-"));
    dirs.push(runs);
    expect(() => setTriage(runs, "abcdabcdabcdabcd", "closed", "")).toThrow(/status/);
    expect(() => setTriage(runs, "../etc/passwd", "open", "")).toThrow(/id/);
  });
});
