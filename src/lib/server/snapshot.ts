import path from "node:path";
import type { Snapshot } from "#lib/types";
import { isDemoDir, resolveRunsDir } from "./config";
import { tailFile } from "./log";
import { loadRuns } from "./runs";
import { readSourcePreview } from "./source";
import type { SourcePreview } from "#lib/types";
import { uiSweepState } from "./sweep-manager";

export function buildSnapshot(): Snapshot {
  const resolved = resolveRunsDir();
  const loaded = loadRuns(resolved.dir);
  const ui = uiSweepState();
  const warning = resolved.missing ? `Runs directory does not exist: ${resolved.dir}` : loaded.warning;
  const active = loaded.active || ui.running;
  const statusText = ui.running ? `UI sweep running · ${ui.mode ?? "sweep"}` : loaded.statusText;
  return {
    runsDir: resolved.dir,
    source: resolved.source,
    demo: isDemoDir(resolved.dir),
    warning,
    refreshedAt: new Date().toISOString(),
    statusText,
    active,
    metrics: loaded.metrics,
    repos: loaded.repos,
    findings: loaded.findings,
    categories: loaded.categories,
    log: {
      overnight: tailFile(path.join(resolved.dir, "overnight.log")),
      ui: ui.lines,
    },
    uiSweep: {
      running: ui.running,
      mode: ui.mode,
      startedAt: ui.startedAt,
      pid: ui.pid,
      target: ui.target,
      exitCode: ui.exitCode,
    },
  };
}

export function previewFinding(repo: string, file: string, lines: string): SourcePreview {
  const resolved = resolveRunsDir();
  const loaded = loadRuns(resolved.dir);
  const row = loaded.repos.find((item) => item.name === repo);
  if (!row) return { available: false, reason: "Repo is not in this runs directory." };
  return readSourcePreview(row.repoRoot, file, lines);
}
