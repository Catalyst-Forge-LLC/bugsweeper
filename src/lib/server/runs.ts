import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CANDIDATE_MIN_CONFIDENCE } from "#lib/findings";
import type {
  Finding,
  Metrics,
  RepoRow,
  Severity,
  SeverityCounts,
  TriageState,
  Verification,
  Verdict,
} from "#lib/types";
import { readTriage, type TriageFile } from "./triage";

export interface LoadedRuns {
  warning: string | null;
  statusText: string;
  active: boolean;
  metrics: Metrics;
  repos: RepoRow[];
  findings: Finding[];
  categories: string[];
}

const cache = new Map<string, { sig: string; loaded: LoadedRuns }>();

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readText(file: string): string | null {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

export function findingId(repo: string, file: string, lines: string, title: string): string {
  return crypto.createHash("sha1").update(`${repo}\0${file}\0${lines}\0${title}`).digest("hex").slice(0, 16);
}

function asSeverity(value: unknown): Severity | null {
  const s = String(value ?? "").toLowerCase().trim();
  if (s === "high" || s === "medium" || s === "low") return s;
  if (s.startsWith("crit")) return "high";
  return null;
}

function clamp01(value: unknown): number {
  let n = Number(value);
  if (!Number.isFinite(n)) return 0.5;
  if (n > 1 && n <= 100) n = n / 100;
  return Math.max(0, Math.min(1, n));
}

function asVerdict(value: unknown): Verdict {
  const s = String(value ?? "").toLowerCase().trim();
  if (s === "confirmed" || s === "uncertain" || s === "rejected") return s;
  return "unverified";
}

function strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string").slice(0, limit);
}

function parseVerification(raw: unknown): Verification | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const opinion = v.second_opinion;
  let second: Verification["second_opinion"];
  if (opinion && typeof opinion === "object") {
    const o = opinion as Record<string, unknown>;
    second = {
      verdict: String(o.verdict ?? ""),
      reason: String(o.reason ?? ""),
      trigger: String(o.trigger ?? ""),
      ...(Number.isFinite(Number(o.tool_calls)) ? { tool_calls: Number(o.tool_calls) } : {}),
    };
  }
  return {
    verdict: String(v.verdict ?? ""),
    trigger: String(v.trigger ?? ""),
    verified_severity: asSeverity(v.verified_severity),
    reason: String(v.reason ?? ""),
    evidence_files: strings(v.evidence_files, 8),
    ...(Number.isFinite(Number(v.rounds)) ? { rounds: Number(v.rounds) } : {}),
    ...(Number.isFinite(Number(v.tool_calls)) ? { tool_calls: Number(v.tool_calls) } : {}),
    files_read: strings(v.files_read, 12),
    ...(typeof v.model === "string" ? { model: v.model } : {}),
    ...(Number.isFinite(Number(v.elapsed_ms)) ? { elapsed_ms: Number(v.elapsed_ms) } : {}),
    ...(typeof v.verified_at === "string" ? { verified_at: v.verified_at } : {}),
    ...(second ? { second_opinion: second } : {}),
    ...(typeof v.downgraded_from === "string" ? { downgraded_from: v.downgraded_from } : {}),
    ...(typeof v.downgraded_because === "string" ? { downgraded_because: v.downgraded_because } : {}),
    ...(v.source_changed === true ? { source_changed: true } : {}),
    ...(typeof v.error === "string" ? { error: v.error } : {}),
  };
}

function emptyCounts(): SeverityCounts {
  return { high: 0, medium: 0, low: 0 };
}

function parseStatus(markdown: string | null): string | null {
  if (!markdown) return null;
  const match = markdown.match(/^- Status:\s+\*\*(.+?)\*\*/m);
  return match ? match[1].trim() : null;
}

export function statusIsActive(status: string): boolean {
  return /\brunning\b/i.test(status);
}

function directorySignature(dir: string): string {
  if (!fs.existsSync(dir)) return "missing";
  const parts: string[] = [];
  const walk = (current: string, depth: number) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      parts.push("!");
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (ent.name.startsWith(".") && ent.name !== ".bugsweeper-triage.json") continue;
      if (ent.name === "node_modules") continue;
      const full = path.join(current, ent.name);
      let stat: fs.Stats;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      parts.push(`${ent.name}:${stat.size}:${stat.mtimeMs}`);
      if (ent.isDirectory() && depth < 3) walk(full, depth + 1);
    }
  };
  walk(dir, 0);
  return parts.join("|");
}

function findingsFromFile(
  repo: string,
  repoRoot: string | null,
  record: Record<string, unknown>,
  triage: TriageFile,
): Finding[] {
  const file = typeof record.file === "string" ? record.file : "";
  if (!file || !Array.isArray(record.findings)) return [];
  const out: Finding[] = [];
  for (const item of record.findings) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const stage1 = asSeverity(raw.severity) ?? "low";
    const verification = parseVerification(raw.verification);
    const verdict = verification ? asVerdict(verification.verdict) : "unverified";
    const severity = verification?.verified_severity ?? stage1;
    const lines = String(raw.lines ?? "").trim();
    const title = String(raw.title ?? "").trim();
    const id = findingId(repo, file, lines, title);
    const saved = triage.items[id];
    const triageState: TriageState = {
      status: saved?.status ?? "open",
      note: saved?.note ?? "",
    };
    out.push({
      id,
      repo,
      repoRoot,
      file,
      lines,
      title: title || "(untitled)",
      mechanism: String(raw.mechanism ?? "").trim(),
      category: String(raw.category ?? "").trim() || "other",
      confidence: clamp01(raw.confidence),
      severity,
      stage1Severity: stage1,
      verdict,
      verification,
      triage: triageState,
    });
  }
  return out;
}

function countsFromFindings(findings: Finding[]) {
  const confirmed = emptyCounts();
  let uncertain = 0;
  let rejected = 0;
  let unverified = 0;
  let candidates = 0;
  for (const finding of findings) {
    if (finding.verdict === "unverified" && finding.confidence < CANDIDATE_MIN_CONFIDENCE) continue;
    candidates++;
    if (finding.verdict === "confirmed") confirmed[finding.severity]++;
    else if (finding.verdict === "uncertain") uncertain++;
    else if (finding.verdict === "rejected") rejected++;
    else unverified++;
  }
  return { confirmed, uncertain, rejected, unverified, candidates };
}

function readFileRecords(repoDir: string): Record<string, unknown>[] {
  const filesDir = path.join(repoDir, "files");
  if (!fs.existsSync(filesDir)) return [];
  const records: Record<string, unknown>[] = [];
  let names: string[] = [];
  try {
    names = fs.readdirSync(filesDir);
  } catch {
    return records;
  }
  for (const name of names) {
    if (!name.endsWith(".json") || name.endsWith(".tmp")) continue;
    const record = readJson(path.join(filesDir, name));
    if (record && typeof record.file === "string") records.push(record);
  }
  return records;
}

function isQueued(repo: RepoRow): boolean {
  if (repo.scannedOk > 0) return false;
  if (/queue/i.test(repo.status)) return true;
  if (repo.pending > 0) return true;
  return !repo.generatedAt && repo.eligible === 0;
}

function readRuns(dir: string): LoadedRuns {
  if (!fs.existsSync(dir)) {
    return {
      warning: `Runs directory does not exist: ${dir}`,
      statusText: "idle",
      active: false,
      metrics: {
        reposScanned: 0,
        reposQueued: 0,
        reposTotal: 0,
        filesScanned: 0,
        filesEligible: 0,
        confirmed: emptyCounts(),
        uncertain: 0,
        rejected: 0,
        unverified: 0,
      },
      repos: [],
      findings: [],
      categories: [],
    };
  }

  const triage = readTriage(dir);
  const state = readJson(path.join(dir, "sweep-state.json"));
  const stateRepos =
    state?.repos && typeof state.repos === "object" ? (state.repos as Record<string, Record<string, unknown>>) : {};
  const statusText = parseStatus(readText(path.join(dir, "SUMMARY.md"))) ?? "";

  const names = new Set<string>();
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory() && !ent.name.startsWith(".")) names.add(ent.name);
  }
  for (const name of Object.keys(stateRepos)) names.add(name);

  const repos: RepoRow[] = [];
  const findings: Finding[] = [];

  for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
    const repoDir = path.join(dir, name);
    const summary = fs.existsSync(repoDir) ? readJson(path.join(repoDir, "summary.json")) : null;
    const records = fs.existsSync(repoDir) ? readFileRecords(repoDir) : [];
    const repoRoot = typeof summary?.repoRoot === "string" ? summary.repoRoot : null;
    const repoFindings = records.flatMap((record) => findingsFromFile(name, repoRoot, record, triage));
    findings.push(...repoFindings);
    const derived = countsFromFindings(repoFindings);
    const confirmedRaw = summary?.confirmed;
    const confirmed =
      confirmedRaw && typeof confirmedRaw === "object"
        ? {
            high: num((confirmedRaw as Record<string, unknown>).high),
            medium: num((confirmedRaw as Record<string, unknown>).medium),
            low: num((confirmedRaw as Record<string, unknown>).low),
          }
        : derived.confirmed;
    const stateEntry = stateRepos[name] ?? {};
    const elapsed = Number(stateEntry.elapsed_ms);
    const fallbackStatus = !summary && records.length === 0
      ? "queued"
      : num(summary?.pending) > 0 && num(summary?.scanned_ok) === 0
        ? "queued"
        : num(summary?.pending) > 0
          ? "in progress"
          : "scanned";
    repos.push({
      name,
      repoRoot,
      model: typeof summary?.model === "string" ? summary.model : null,
      generatedAt: typeof summary?.generated_at === "string" ? summary.generated_at : null,
      eligible: summary ? num(summary.eligible) : records.length,
      scannedOk: summary ? num(summary.scanned_ok) : records.filter((r) => r.status === "ok").length,
      truncated: summary ? num(summary.truncated) : 0,
      errored: summary ? num(summary.errored) : records.filter((r) => r.status && r.status !== "ok" && r.status !== "truncated").length,
      pending: summary ? num(summary.pending) : 0,
      candidates: summary ? num(summary.candidates) : derived.candidates,
      confirmed,
      uncertain: summary ? num(summary.uncertain) : derived.uncertain,
      rejected: summary ? num(summary.rejected) : derived.rejected,
      unverified: summary ? num(summary.unverified) : derived.unverified,
      elapsedMs: Number.isFinite(elapsed) ? elapsed : null,
      status: typeof stateEntry.status === "string" && stateEntry.status ? stateEntry.status : fallbackStatus,
    });
  }

  const metrics: Metrics = {
    reposScanned: repos.filter((repo) => repo.scannedOk > 0).length,
    reposQueued: repos.filter(isQueued).length,
    reposTotal: repos.length,
    filesScanned: repos.reduce((sum, repo) => sum + repo.scannedOk, 0),
    filesEligible: repos.reduce((sum, repo) => sum + repo.eligible, 0),
    confirmed: {
      high: repos.reduce((sum, repo) => sum + repo.confirmed.high, 0),
      medium: repos.reduce((sum, repo) => sum + repo.confirmed.medium, 0),
      low: repos.reduce((sum, repo) => sum + repo.confirmed.low, 0),
    },
    uncertain: repos.reduce((sum, repo) => sum + repo.uncertain, 0),
    rejected: repos.reduce((sum, repo) => sum + repo.rejected, 0),
    unverified: repos.reduce((sum, repo) => sum + repo.unverified, 0),
  };

  const categories = [...new Set(findings.map((finding) => finding.category))].sort((a, b) => a.localeCompare(b));
  const resolvedStatus = statusText || repos.find((repo) => statusIsActive(repo.status))?.status || "idle";
  return {
    warning: null,
    statusText: resolvedStatus,
    active: statusIsActive(resolvedStatus),
    metrics,
    repos,
    findings,
    categories,
  };
}

export function loadRuns(runsDir: string, opts?: { fresh?: boolean }): LoadedRuns {
  const dir = path.resolve(runsDir);
  if (opts?.fresh) return readRuns(dir);
  const sig = directorySignature(dir);
  const hit = cache.get(dir);
  if (hit && hit.sig === sig) return hit.loaded;
  const loaded = readRuns(dir);
  cache.set(dir, { sig, loaded });
  return loaded;
}

export function invalidateRuns(runsDir?: string): void {
  if (!runsDir) {
    cache.clear();
    return;
  }
  cache.delete(path.resolve(runsDir));
}
