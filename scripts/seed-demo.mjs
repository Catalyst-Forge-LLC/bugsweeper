#!/usr/bin/env node
// Builds fixtures/demo-runs from the checked-in sample sweep JSON plus a tiny local checkout.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runs = path.join(root, "fixtures", "demo-runs");
const sampleSummary = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/sample-summary.json"), "utf8"));
const sampleFile = path.join(root, "tests/fixtures/sample-file-result.json");
const model = sampleSummary.model;
const when = "2026-12-12T05:52:16.397Z";

function lineOf(rel, needle) {
  const lines = fs.readFileSync(path.join(root, "fixtures/sample-src/widgetkit", rel), "utf8").split("\n");
  const index = lines.findIndex((line) => line.includes(needle));
  if (index < 0) throw new Error(`marker ${needle} missing in ${rel}`);
  return String(index + 1);
}

function fileResult(rel, findings, extra = {}) {
  return {
    file: rel,
    sha1: extra.sha1 ?? "demo",
    bytes: extra.bytes ?? 1200,
    lines: extra.lines ?? 80,
    model,
    scanned_at: extra.scanned_at ?? "2026-12-12T04:40:00.000Z",
    finish_reason: "stop",
    findings,
    status: "ok",
    elapsed_ms: extra.elapsed_ms ?? 18000,
    verified_at: extra.verified_at ?? when,
  };
}

function confirmed(partial) {
  return {
    severity: partial.severity ?? "medium",
    category: partial.category,
    lines: partial.lines,
    title: partial.title,
    mechanism: partial.mechanism,
    confidence: partial.confidence,
    verification: {
      verdict: "confirmed",
      trigger: partial.trigger,
      verified_severity: partial.severity ?? "medium",
      reason: partial.reason,
      evidence_files: partial.evidence,
      rounds: partial.rounds ?? 3,
      tool_calls: partial.tool_calls ?? 4,
      files_read: partial.evidence,
      model,
      elapsed_ms: 22000,
      verified_at: when,
      ...(partial.second
        ? { second_opinion: partial.second }
        : {
            second_opinion: {
              verdict: "confirmed",
              reason: partial.reason,
              trigger: partial.trigger,
              tool_calls: 3,
            },
          }),
    },
  };
}

const hrefLine = lineOf("src/render.ts", 'href="${href}"');
const jobLine = lineOf("src/jobs.ts", "updated_at.localeCompare");
const uncertainLine = lineOf("src/pad.ts", "cited-uncertain");
const rejectedLine = lineOf("src/pad.ts", "cited-rejected");

const widgetFindings = {
  "src/render.ts": [
    confirmed({
      severity: "high",
      category: "security",
      lines: hrefLine,
      title: "javascript: URLs are written straight into href",
      mechanism:
        "renderLink escapes the label but interpolates href into the anchor unchanged. isAllowedHref exists and is never called, so a javascript: URL survives into the document.",
      confidence: 0.93,
      trigger: 'renderDocument([{ label: "docs", href: "javascript:alert(1)" }]) emits a link that runs script on click.',
      reason: `src/render.ts:${hrefLine} writes href into the attribute. isAllowedHref, which rejects non-http(s)/mailto schemes, is unused.`,
      evidence: ["src/render.ts"],
      tool_calls: 5,
      second: {
        verdict: "confirmed",
        reason: `The helper at isAllowedHref is not referenced by renderLink. A javascript: href is copied into the HTML at line ${hrefLine}.`,
        trigger: 'Pass href "javascript:alert(document.domain)" through renderDocument.',
        tool_calls: 4,
      },
    }),
  ],
  "src/jobs.ts": [
    confirmed({
      severity: "medium",
      category: "error-handling",
      lines: jobLine,
      title: "listJobs crashes when updated_at is missing",
      mechanism:
        "readJobs accepts objects that only have id and name. listJobs then calls localeCompare on updated_at, which is optional at runtime, so a corrupt file throws and the whole listing fails.",
      confidence: 0.9,
      trigger: 'listJobs(\'[{"id":"a","name":"one"}]\') throws TypeError because updated_at is undefined.',
      reason: `src/jobs.ts:${jobLine} calls a.updated_at.localeCompare without checking the field readJobs left optional.`,
      evidence: ["src/jobs.ts"],
    }),
  ],
  "src/pad.ts": [
    {
      severity: "low",
      category: "edge-case",
      lines: uncertainLine,
      title: "clipLabel drops the last kept character",
      mechanism: "Values longer than 12 characters are sliced to 11 with no ellipsis, so labels that differ only at the end become identical.",
      confidence: 0.66,
      verification: {
        verdict: "uncertain",
        trigger: "none",
        verified_severity: "low",
        reason: "The slice is deliberate for a fixed column, and no caller treats the result as a unique key.",
        evidence_files: ["src/pad.ts"],
        rounds: 2,
        tool_calls: 3,
        files_read: ["src/pad.ts"],
        model,
        elapsed_ms: 14000,
        verified_at: when,
        downgraded_from: "confirmed",
        downgraded_because: "second skeptic pass rejected: truncation is intentional and not load-bearing",
        second_opinion: {
          verdict: "rejected",
          reason: "clipLabel is only used for display. Losing one character does not change stored data.",
          trigger: "none",
          tool_calls: 2,
        },
      },
    },
    {
      severity: "low",
      category: "logic",
      lines: rejectedLine,
      title: "indexLabel is off-by-one when the first run is discarded",
      mechanism: "When discardFirst is true the function returns the raw index, which the claim says makes counted runs start at 0.",
      confidence: 0.7,
      verification: {
        verdict: "rejected",
        trigger: "none",
        verified_severity: "low",
        reason: "Callers pass the loop index already shifted: the discarded sample is index 0 and is not printed. Counted rows stay 1-based.",
        evidence_files: ["src/pad.ts"],
        rounds: 2,
        tool_calls: 4,
        files_read: ["src/pad.ts"],
        model,
        elapsed_ms: 16000,
        verified_at: when,
        second_opinion: {
          verdict: "rejected",
          reason: "The printer skips index 0 before calling indexLabel, so the returned value is the displayed run number.",
          trigger: "none",
          tool_calls: 2,
        },
      },
    },
  ],
};

function tally(files) {
  const confirmed = { high: 0, medium: 0, low: 0 };
  let uncertain = 0;
  let rejected = 0;
  let unverified = 0;
  let candidates = 0;
  let hidden = 0;
  for (const findings of Object.values(files)) {
    for (const finding of findings) {
      const verdict = finding.verification?.verdict;
      const normalized = verdict === "confirmed" || verdict === "uncertain" || verdict === "rejected" ? verdict : "unverified";
      const severity = finding.verification?.verified_severity || finding.severity;
      if (normalized === "unverified" && finding.confidence < 0.65) {
        hidden++;
        continue;
      }
      candidates++;
      if (normalized === "confirmed") confirmed[severity]++;
      else if (normalized === "uncertain") uncertain++;
      else if (normalized === "rejected") rejected++;
      else unverified++;
    }
  }
  return { confirmed, uncertain, rejected, unverified, candidates, hidden };
}

function writeRepo(name, summary, files) {
  const dir = path.join(runs, name);
  fs.mkdirSync(path.join(dir, "files"), { recursive: true });
  fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  for (const [rel, findings] of Object.entries(files)) {
    const safe = rel.replace(/[\\/]+/g, "__");
    fs.writeFileSync(path.join(dir, "files", safe + ".json"), JSON.stringify(fileResult(rel, findings), null, 2) + "\n");
  }
}

fs.rmSync(runs, { recursive: true, force: true });
fs.mkdirSync(runs, { recursive: true });

const bench = JSON.parse(fs.readFileSync(sampleFile, "utf8"));
const ollanetFiles = { [bench.file]: bench.findings };
for (const top of sampleSummary.top_confirmed) {
  const finding = confirmed({
    severity: top.severity,
    category: top.file.endsWith(".mjs") ? "security" : "logic",
    lines: top.lines,
    title: top.title,
    mechanism: top.reason,
    confidence: top.confidence,
    trigger: top.reason.slice(0, 280),
    reason: top.reason,
    evidence: [top.file],
  });
  (ollanetFiles[top.file] ??= []).push(finding);
}
ollanetFiles["src/text.ts"] = [
  confirmed({
    severity: "low",
    category: "edge-case",
    lines: "18-21",
    title: "pad() drops the last character of an exact-width label",
    mechanism: "A label whose length equals the column width is sliced to width-1 and a space is appended, so the last glyph never appears.",
    confidence: 0.7,
    trigger: "Pass a 24-character model name into pad(name, 24).",
    reason: "src/text.ts:19 uses slice(0, width - 1) whenever length >= width, including the equal case.",
    evidence: ["src/text.ts"],
  }),
  confirmed({
    severity: "low",
    category: "edge-case",
    lines: "44",
    title: "empty table row still prints a trailing separator",
    mechanism: "row([]) joins an empty list and then the caller always appends a newline plus a rule, leaving a blank band in the report.",
    confidence: 0.68,
    trigger: "Render a summary whose model list is empty.",
    reason: "src/text.ts:44 returns an empty string for no cells, and the report writer does not skip that row.",
    evidence: ["src/text.ts"],
  }),
];
ollanetFiles["src/legacy.ts"] = [
  {
    severity: "medium",
    category: "logic",
    lines: "88-96",
    title: "retry loop spins when choices is an empty array",
    mechanism: "The claim says an empty choices array fails the length check and retries forever.",
    confidence: 0.71,
    verification: {
      verdict: "uncertain",
      trigger: "none",
      verified_severity: "low",
      reason: "An empty choices array returns before the retry loop. The first pass treated that return as a spin.",
      evidence_files: ["src/legacy.ts"],
      rounds: 3,
      tool_calls: 6,
      files_read: ["src/legacy.ts"],
      model,
      elapsed_ms: 31000,
      verified_at: when,
      downgraded_from: "confirmed",
      downgraded_because: "second skeptic pass rejected: empty choices returns immediately",
      second_opinion: {
        verdict: "rejected",
        reason: "src/legacy.ts returns a parse error when choices.length is 0, so the loop is not entered.",
        trigger: "none",
        tool_calls: 4,
      },
    },
  },
  {
    severity: "medium",
    category: "race",
    lines: "120-128",
    title: "two sweeps can append to the same report",
    mechanism: "The claim says BUG_SWEEP.md is appended without a lock.",
    confidence: 0.8,
    verification: {
      verdict: "rejected",
      trigger: "none",
      verified_severity: "medium",
      reason: "The writer uses a temp file plus rename, and a lock file refuses a second sweep-all. Concurrent append does not happen.",
      evidence_files: ["src/legacy.ts"],
      rounds: 2,
      tool_calls: 3,
      files_read: ["src/legacy.ts"],
      model,
      elapsed_ms: 12000,
      verified_at: when,
    },
  },
];

const ollanetTally = tally(ollanetFiles);
writeRepo("ollanet", {
  repo: "ollanet",
  repoRoot: sampleSummary.repoRoot,
  generated_at: sampleSummary.generated_at,
  model,
  eligible: 36,
  scanned_ok: 36,
  truncated: 0,
  errored: 0,
  pending: 0,
  candidates: ollanetTally.candidates,
  hidden_below_threshold: ollanetTally.hidden,
  confirmed: ollanetTally.confirmed,
  uncertain: ollanetTally.uncertain,
  rejected: ollanetTally.rejected,
  unverified: ollanetTally.unverified,
  top_confirmed: sampleSummary.top_confirmed,
}, ollanetFiles);

fs.copyFileSync(sampleFile, path.join(runs, "ollanet", "files", "src__bench.ts.json"));

const widgetTally = tally(widgetFindings);
writeRepo("widgetkit", {
  repo: "widgetkit",
  repoRoot: "fixtures/sample-src/widgetkit",
  generated_at: "2026-12-12T05:40:11.000Z",
  model,
  eligible: 3,
  scanned_ok: 3,
  truncated: 0,
  errored: 0,
  pending: 0,
  candidates: widgetTally.candidates,
  hidden_below_threshold: widgetTally.hidden,
  confirmed: widgetTally.confirmed,
  uncertain: widgetTally.uncertain,
  rejected: widgetTally.rejected,
  unverified: widgetTally.unverified,
  top_confirmed: [
    {
      title: "javascript: URLs are written straight into href",
      file: "src/render.ts",
      lines: hrefLine,
      severity: "high",
      confidence: 0.93,
      reason: `src/render.ts:${hrefLine} writes href into the attribute. isAllowedHref is unused.`,
    },
    {
      title: "listJobs crashes when updated_at is missing",
      file: "src/jobs.ts",
      lines: jobLine,
      severity: "medium",
      confidence: 0.9,
      reason: `src/jobs.ts:${jobLine} calls localeCompare on an optional updated_at.`,
    },
  ],
}, widgetFindings);

writeRepo("northstar", {
  repo: "northstar",
  repoRoot: "/path/to/workspace/northstar",
  generated_at: "2026-12-12T04:12:04.000Z",
  model,
  eligible: 18,
  scanned_ok: 0,
  truncated: 0,
  errored: 0,
  pending: 18,
  candidates: 0,
  hidden_below_threshold: 0,
  confirmed: { high: 0, medium: 0, low: 0 },
  uncertain: 0,
  rejected: 0,
  unverified: 0,
  top_confirmed: [],
}, {});
fs.rmSync(path.join(runs, "northstar", "files"), { recursive: true, force: true });

fs.writeFileSync(path.join(runs, "sweep-state.json"), JSON.stringify({
  started_at: "2026-12-12T04:12:01.000Z",
  repos: {
    ollanet: { elapsed_ms: 4980000, status: "ok (pass 2)" },
    widgetkit: { elapsed_ms: 186000, status: "ok (pass 2)" },
    northstar: { elapsed_ms: 0, status: "queued" },
  },
}, null, 2) + "\n");

const totals = {
  h: ollanetTally.confirmed.high + widgetTally.confirmed.high,
  m: ollanetTally.confirmed.medium + widgetTally.confirmed.medium,
  l: ollanetTally.confirmed.low + widgetTally.confirmed.low,
  unc: ollanetTally.uncertain + widgetTally.uncertain,
  rej: ollanetTally.rejected + widgetTally.rejected,
};
const summaryMd = [
  "# Overnight bug sweep — morning dashboard",
  "",
  "- Status: **idle — demo fixture**",
  "- Started: 12/12/2026, 4:12:01 AM · updated: 12/12/2026, 5:52:16 AM",
  `- Model: \`${model}\` @ \`http://127.0.0.1:8000/v1\` · Stage 1 candidates (conf >= 0.65) → Stage 2 tool-assisted skeptic (+ second-opinion pass on confirmations)`,
  "- Read-only: no scanned repo is modified; all output lives under `fixtures/demo-runs/`",
  `- Totals: 39 files scanned / 57 eligible · **confirmed ${totals.h} high / ${totals.m} medium / ${totals.l} low** · ${totals.unc} uncertain · ${totals.rej} rejected · 1h26m model/wall time`,
  "",
  "| Repo | Eligible files | Scanned ok | Pending/errored | Confirmed H / M / L | Uncertain | Rejected | Unverified | Elapsed | Status |",
  "|---|---|---|---|---|---|---|---|---|---|",
  `| [ollanet](ollanet/BUG_SWEEP.md) | 36 | 36 | 0 | ${ollanetTally.confirmed.high} / ${ollanetTally.confirmed.medium} / ${ollanetTally.confirmed.low} | ${ollanetTally.uncertain} | ${ollanetTally.rejected} | ${ollanetTally.unverified} | 1h23m | ok (pass 2) |`,
  `| [widgetkit](widgetkit/BUG_SWEEP.md) | 3 | 3 | 0 | ${widgetTally.confirmed.high} / ${widgetTally.confirmed.medium} / ${widgetTally.confirmed.low} | ${widgetTally.uncertain} | ${widgetTally.rejected} | ${widgetTally.unverified} | 0h03m | ok (pass 2) |`,
  "| northstar | 18 | 0 | 18 | – | – | – | – | 0h00m | queued |",
  "",
].join("\n");
fs.writeFileSync(path.join(runs, "SUMMARY.md"), summaryMd);

fs.writeFileSync(path.join(runs, "overnight.log"), [
  "[12/12/2026, 4:12:01 AM] sweep-all starting · workspace /path/to/workspace · endpoint http://127.0.0.1:8000/v1",
  "[12/12/2026, 4:12:04 AM] queued 3 repos with eligible files: ollanet(36), widgetkit(3), northstar(18)",
  "[12/12/2026, 4:12:04 AM] === pass 1 (breadth) :: ollanet (attempt 1) ===",
  "[12/12/2026, 5:35:12 AM] --- ollanet exit 0 in 1h23m",
  "[12/12/2026, 5:35:18 AM] === pass 2 (everything left) :: widgetkit (attempt 1) ===",
  "[12/12/2026, 5:38:22 AM] --- widgetkit exit 0 in 0h03m",
  "[12/12/2026, 5:38:22 AM] northstar left queued",
  "[12/12/2026, 5:38:22 AM] sweep-all idle — demo fixture",
  "",
].join("\n"));

console.log(JSON.stringify({ ollanet: ollanetTally, widgetkit: widgetTally, hrefLine, jobLine }, null, 2));
