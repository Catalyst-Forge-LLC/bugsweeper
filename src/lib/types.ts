export type Severity = "high" | "medium" | "low";
export type Verdict = "confirmed" | "uncertain" | "rejected" | "unverified";
export type TriageStatus = "open" | "fixed" | "wontfix" | "false-positive";
export type RunsSource = "override" | "env" | "default" | "demo";

export interface SeverityCounts {
  high: number;
  medium: number;
  low: number;
}

export interface SecondOpinion {
  verdict: string;
  reason: string;
  trigger: string;
  tool_calls?: number;
}

export interface Verification {
  verdict: string;
  trigger: string;
  verified_severity: Severity | null;
  reason: string;
  evidence_files: string[];
  rounds?: number;
  tool_calls?: number;
  files_read: string[];
  model?: string;
  elapsed_ms?: number;
  verified_at?: string;
  second_opinion?: SecondOpinion;
  downgraded_from?: string;
  downgraded_because?: string;
  source_changed?: boolean;
  error?: string;
}

export interface TriageState {
  status: TriageStatus;
  note: string;
}

export interface Finding {
  id: string;
  repo: string;
  repoRoot: string | null;
  file: string;
  lines: string;
  title: string;
  mechanism: string;
  category: string;
  confidence: number;
  severity: Severity;
  stage1Severity: Severity;
  verdict: Verdict;
  verification: Verification | null;
  triage: TriageState;
}

export interface RepoRow {
  name: string;
  repoRoot: string | null;
  model: string | null;
  generatedAt: string | null;
  eligible: number;
  scannedOk: number;
  truncated: number;
  errored: number;
  pending: number;
  candidates: number;
  confirmed: SeverityCounts;
  uncertain: number;
  rejected: number;
  unverified: number;
  elapsedMs: number | null;
  status: string;
}

export interface Metrics {
  reposScanned: number;
  reposQueued: number;
  reposTotal: number;
  filesScanned: number;
  filesEligible: number;
  confirmed: SeverityCounts;
  uncertain: number;
  rejected: number;
  unverified: number;
}

export interface UiSweepState {
  running: boolean;
  mode: "repo" | "workspace" | null;
  startedAt: string | null;
  pid: number | null;
  target: string | null;
  exitCode: number | null;
}

export interface Snapshot {
  runsDir: string;
  source: RunsSource;
  demo: boolean;
  warning: string | null;
  refreshedAt: string;
  statusText: string;
  active: boolean;
  metrics: Metrics;
  repos: RepoRow[];
  findings: Finding[];
  categories: string[];
  log: { overnight: string[]; ui: string[] };
  uiSweep: UiSweepState;
}

export interface SourceLine {
  n: number;
  text: string;
  hit: boolean;
}

export interface SourcePreview {
  available: boolean;
  reason?: string;
  file?: string;
  start?: number;
  end?: number;
  targetStart?: number;
  targetEnd?: number;
  lines?: SourceLine[];
}

export interface FindingQuery {
  verdict: Verdict | "all";
  severity: Severity | "all";
  category: string;
  repo: string;
  minConfidence: number;
  triage: TriageStatus | "all";
  q: string;
}
