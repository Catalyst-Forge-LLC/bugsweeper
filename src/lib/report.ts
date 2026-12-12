import type { Finding } from "./types";
import { formatConfidence } from "./format";

function fence(value: string | null | undefined): string {
  if (!value) return "";
  return "`" + value.replace(/`/g, "'") + "`";
}

export function findingMarkdown(f: Finding): string {
  const v = f.verification;
  const lines: string[] = [];
  lines.push(`# ${f.title || "Untitled finding"}`, "");
  lines.push(`- Repo: ${f.repo}${f.repoRoot ? ` (${fence(f.repoRoot)})` : ""}`);
  lines.push(`- File: ${fence(`${f.file}:${f.lines || "?"}`)}`);
  lines.push(`- Severity: ${f.severity} (stage 1: ${f.stage1Severity})`);
  lines.push(`- Confidence: ${formatConfidence(f.confidence)}`);
  lines.push(`- Verdict: ${f.verdict}`);
  lines.push(`- Category: ${f.category}`);
  lines.push("", "## Stage 1 — claim and mechanism", "", f.mechanism || "_No mechanism recorded._", "");
  lines.push("## Stage 2 — skeptic", "");
  if (!v) {
    lines.push("_Not verified yet._");
  } else {
    lines.push(`- Verdict: ${v.verdict}`);
    if (v.verified_severity) lines.push(`- Verified severity: ${v.verified_severity}`);
    lines.push(`- Concrete trigger: ${v.trigger || "_none_"}`);
    lines.push(`- Reason: ${v.reason || "_none_"}`);
    if (v.evidence_files.length) lines.push(`- Evidence: ${v.evidence_files.map((e) => fence(e)).join(", ")}`);
    if (v.downgraded_from) {
      lines.push(`- Downgraded from ${v.downgraded_from}${v.downgraded_because ? `: ${v.downgraded_because}` : ""}`);
    }
    if (v.second_opinion) {
      lines.push("", "## Second opinion", "");
      lines.push(`- Verdict: ${v.second_opinion.verdict}`);
      lines.push(`- Trigger: ${v.second_opinion.trigger || "_none_"}`);
      lines.push(`- Reason: ${v.second_opinion.reason || "_none_"}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

export function bugPrompt(f: Finding): string {
  return [
    "Fix this bug in the local repository. Change only what is required to remove the concrete trigger. Do not refactor unrelated code. When you are done, name the trigger the fix covers.",
    "",
    findingMarkdown(f),
  ].join("\n");
}
