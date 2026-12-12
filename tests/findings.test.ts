import { describe, expect, it } from "vitest";
import { filterFindings } from "../src/lib/findings";
import type { Finding, Severity, TriageStatus, Verdict } from "../src/lib/types";

function finding(partial: Partial<Finding> & Pick<Finding, "id" | "title" | "severity" | "verdict">): Finding {
  return {
    repo: "demo",
    repoRoot: null,
    file: "src/a.ts",
    lines: "1",
    mechanism: "",
    category: "logic",
    confidence: 0.8,
    stage1Severity: partial.severity,
    verification: null,
    triage: { status: "open", note: "" },
    ...partial,
  };
}

const rows: Finding[] = [
  finding({ id: "1", title: "low confirmed", severity: "low" as Severity, verdict: "confirmed" as Verdict, confidence: 0.95, file: "src/low.ts", lines: "3" }),
  finding({ id: "2", title: "medium weaker", severity: "medium", verdict: "confirmed", confidence: 0.7, file: "src/mid.ts", lines: "9", category: "race", mechanism: "lost update on counter" }),
  finding({ id: "3", title: "medium stronger", severity: "medium", verdict: "confirmed", confidence: 0.91, file: "src/mid.ts", lines: "4" }),
  finding({ id: "4", title: "high hit", severity: "high", verdict: "confirmed", confidence: 0.8, repo: "other", file: "src/sec.ts", lines: "12", category: "security" }),
  finding({ id: "5", title: "unsure", severity: "high", verdict: "uncertain", confidence: 0.66, triage: { status: "fixed" as TriageStatus, note: "patched" } }),
  finding({ id: "6", title: "nope", severity: "low", verdict: "rejected", confidence: 0.4, mechanism: "guard already returns" }),
  finding({ id: "7", title: "raw claim", severity: "medium", verdict: "unverified", confidence: 0.5 }),
];

describe("filterFindings", () => {
  it("defaults to confirmed, high then medium then low, then confidence", () => {
    const out = filterFindings(rows);
    expect(out.map((item) => item.id)).toEqual(["4", "3", "2", "1"]);
  });

  it("filters verdict, severity, category, repo, confidence, triage, and text", () => {
    expect(filterFindings(rows, { verdict: "uncertain" }).map((item) => item.id)).toEqual(["5"]);
    expect(filterFindings(rows, { verdict: "all", severity: "low" }).map((item) => item.id)).toEqual(["1", "6"]);
    expect(filterFindings(rows, { category: "security" }).map((item) => item.id)).toEqual(["4"]);
    expect(filterFindings(rows, { repo: "other" }).map((item) => item.id)).toEqual(["4"]);
    expect(filterFindings(rows, { minConfidence: 0.9 }).map((item) => item.id)).toEqual(["3", "1"]);
    expect(filterFindings(rows, { verdict: "all", triage: "fixed" }).map((item) => item.id)).toEqual(["5"]);
    expect(filterFindings(rows, { verdict: "all", q: "lost update" }).map((item) => item.id)).toEqual(["2"]);
    expect(filterFindings(rows, { verdict: "rejected", q: "guard already" }).map((item) => item.id)).toEqual(["6"]);
  });
});
