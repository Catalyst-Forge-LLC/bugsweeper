import type { Finding, FindingQuery, Severity, TriageStatus, Verdict } from "./types";

export const SEVERITIES: Severity[] = ["high", "medium", "low"];
export const VERDICTS: Array<Verdict | "all"> = ["confirmed", "uncertain", "rejected", "unverified", "all"];
export const TRIAGE_STATUSES: TriageStatus[] = ["open", "fixed", "wontfix", "false-positive"];
export const CANDIDATE_MIN_CONFIDENCE = 0.65;

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export const DEFAULT_QUERY: FindingQuery = {
  verdict: "confirmed",
  severity: "all",
  category: "all",
  repo: "all",
  minConfidence: 0,
  triage: "all",
  q: "",
};

export function compareFindings(a: Finding, b: Finding): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    b.confidence - a.confidence ||
    a.repo.localeCompare(b.repo) ||
    a.file.localeCompare(b.file) ||
    a.lines.localeCompare(b.lines, undefined, { numeric: true }) ||
    a.title.localeCompare(b.title)
  );
}

function haystack(f: Finding): string {
  const v = f.verification;
  return [
    f.title,
    f.mechanism,
    f.file,
    f.lines,
    f.repo,
    f.category,
    f.verdict,
    f.severity,
    v?.reason,
    v?.trigger,
    v?.second_opinion?.reason,
    v?.second_opinion?.trigger,
    ...(v?.evidence_files ?? []),
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
}

export function filterFindings(findings: Finding[], query: Partial<FindingQuery> = {}): Finding[] {
  const q: FindingQuery = { ...DEFAULT_QUERY, ...query };
  const verdict = q.verdict || "confirmed";
  const severity = q.severity || "all";
  const category = q.category || "all";
  const repo = q.repo || "all";
  const triage = q.triage || "all";
  const min = Number.isFinite(q.minConfidence) ? q.minConfidence : 0;
  const text = q.q.trim().toLowerCase();

  const out = findings.filter((f) => {
    if (verdict !== "all" && f.verdict !== verdict) return false;
    if (severity !== "all" && f.severity !== severity) return false;
    if (category !== "all" && f.category !== category) return false;
    if (repo !== "all" && f.repo !== repo) return false;
    if (f.confidence < min) return false;
    if (triage !== "all" && f.triage.status !== triage) return false;
    if (text && !haystack(f).includes(text)) return false;
    return true;
  });
  out.sort(compareFindings);
  return out;
}
