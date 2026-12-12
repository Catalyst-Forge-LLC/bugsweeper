#!/usr/bin/env node
// bugsweep.mjs — read-only, zero-dependency bug sweep of a git repo with a local OpenAI-compatible model.
// Usage:
//   node bugsweep.mjs <repoDir> --endpoint <url> --model <name> [--limit N] [--out <dir>]
//        [--max-bytes 24000] [--min-confidence 0.65] [--resume] [--order size|path] [--timeout 120000] [--max-tokens 2048]
//        [--verify | --no-verify] [--verify-only] [--no-double-check] [--reverify] [--verify-max-tokens 1024] [--dry-run]
// Stage 1 = candidate scan; Stage 2 = tool-assisted skeptic (read-only read_file/search_repo jailed to the repo root).
// Never writes inside <repoDir>. Results go to --out (default: ./runs/<repoName> next to this script).

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const SOURCE_EXT = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".svelte", ".py", ".go", ".rs"]);
const SKIP_DIRS = new Set(["test", "tests", "__tests__", "dist", "build", "node_modules", "coverage", "vendor", ".git"]);
const SEVERITIES = ["high", "medium", "low"];
const CATEGORIES = new Set(["race", "error-handling", "logic", "security", "resource-leak", "edge-case"]);
const FENCE = "\u0060\u0060\u0060";

function usage(msg) {
  if (msg) console.error("error: " + msg);
  console.error(
    "usage: node bugsweep.mjs <repoDir> --endpoint <url> --model <name> [--limit N] [--out <dir>] " +
        "[--max-bytes 24000] [--min-confidence 0.65] [--resume] [--order size|path] [--timeout 120000] [--max-tokens 2048] [--verify|--no-verify] [--verify-only] [--no-double-check] [--reverify] [--verify-max-tokens 1024] [--skip-dir name] [--dry-run]",
  );
  process.exit(2);
}

function parseArgs(argv) {
  const opts = {
    repoDir: null, endpoint: null, model: null, limit: Infinity,
    out: null, maxBytes: 24000, minConfidence: 0.65, resume: false,
    verify: true, doubleCheck: true, verifyOnly: false, reverify: false, verifyMaxTokens: 1024, dryRun: false,
    order: "size", timeoutMs: 120000, maxTokens: 2048, skipDirs: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => { if (i + 1 >= argv.length) usage(a + " needs a value"); return argv[++i]; };
    switch (a) {
      case "--endpoint": opts.endpoint = next(); break;
      case "--model": opts.model = next(); break;
      case "--limit": opts.limit = Number(next()); break;
      case "--out": opts.out = next(); break;
      case "--max-bytes": opts.maxBytes = Number(next()); break;
      case "--min-confidence": opts.minConfidence = Number(next()); break;
      case "--resume": opts.resume = true; break;
      case "--verify": opts.verify = true; break;
      case "--no-verify": opts.verify = false; break;
      case "--no-double-check": opts.doubleCheck = false; break;
      case "--verify-only": opts.verifyOnly = true; break;
      case "--reverify": opts.reverify = true; break;
      case "--verify-max-tokens": opts.verifyMaxTokens = Number(next()); break;
      case "--dry-run": opts.dryRun = true; break;
      case "--order": opts.order = next(); break;
      case "--skip-dir": {
        const name = next().trim().toLowerCase();
        if (!name || name === "." || name === ".." || /[\\/]/.test(name)) usage("--skip-dir must be a single folder name");
        if (!opts.skipDirs) opts.skipDirs = new Set();
        opts.skipDirs.add(name);
        break;
      }
      case "--timeout": opts.timeoutMs = Number(next()); break;
      case "--max-tokens": opts.maxTokens = Number(next()); break;
      case "-h": case "--help": usage(); break;
      default:
        if (a.startsWith("--")) usage("unknown option " + a);
        if (opts.repoDir) usage("unexpected argument " + a);
        opts.repoDir = a;
    }
  }
  if (!opts.repoDir) usage("missing <repoDir>");
  if (!opts.endpoint) usage("missing --endpoint");
  if (!opts.model) usage("missing --model");
  if (!(opts.limit > 0)) usage("--limit must be > 0");
  if (!["size", "path"].includes(opts.order)) usage("--order must be size or path");
  opts.endpoint = opts.endpoint.replace(/\/+$/, "");
  return opts;
}

const toPosix = (p) => p.split(path.sep).join("/");

function isInside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function skipReason(rel, size, maxBytes, skipDirs = SKIP_DIRS) {
  const parts = rel.split("/");
  const base = parts[parts.length - 1];
  const ext = path.posix.extname(base).toLowerCase();
  if (!SOURCE_EXT.has(ext)) return "not-source";
  if (parts.slice(0, -1).some((d) => skipDirs.has(d.toLowerCase()))) return "skipped-dir";
  if (/\.(test|spec)\./i.test(base)) return "test-file";
  if (/\.min\.(js|mjs|cjs)$/i.test(base) || /(^|[-.])lock\./i.test(base)) return "minified-or-lock";
  if (/\.d\.ts$/i.test(base)) return "declaration-file";
  if (size > maxBytes) return "over-max-bytes";
  return null;
}

function numberLines(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  const width = String(lines.length).length;
  return { count: lines.length, numbered: lines.map((l, i) => String(i + 1).padStart(width, " ") + ": " + l).join("\n") };
}

const SYSTEM_PROMPT = [
  "You are a hostile, meticulous code auditor. You are given ONE source file with 1-indexed line numbers (\"N: code\").",
  "Find only concrete, verifiable bugs: races/TOCTOU, swallowed or mishandled errors, logic errors (off-by-one, wrong comparison, inverted condition), security flaws, resource leaks (unclosed handles, timers, listeners), and edge cases that produce wrong results or crashes on plausible inputs.",
  "",
  "Respond with STRICT JSON ONLY. No markdown, no code fences, no prose before or after. Exact shape:",
  "{",
  "  \"findings\": [",
  "    {",
  "      \"severity\": \"high | medium | low\",",
  "      \"category\": \"race | error-handling | logic | security | resource-leak | edge-case\",",
  "      \"lines\": \"42-51\",",
  "      \"title\": \"short concrete bug title\",",
  "      \"mechanism\": \"exact trigger/interleaving and impact\",",
  "      \"confidence\": 0.85",
  "    }",
  "  ]",
  "}",
  "",
  "Return {\"findings\":[]} if there are no concrete, verifiable bugs in this file. Do NOT report style nits, missing docs, naming, refactoring suggestions, or speculative issues that require unseen callers to misbehave.",
  "Every finding must cite the exact line numbers in this file and explain the specific input or interleaving that triggers it. If you cannot name the trigger, do not report it.",
  "severity: high = data loss, crash, security hole, or corruption in normal use; medium = wrong behavior on realistic inputs; low = wrong behavior only on unusual inputs.",
  "confidence: your probability (0..1) that this is a real bug, not a false positive.",
].join("\n");

function stripFences(s) {
  let t = String(s ?? "").trim();
  t = t.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (t.startsWith(FENCE)) {
    t = t.slice(FENCE.length).replace(/^[a-zA-Z]*[ \t]*\r?\n/, "");
    const end = t.lastIndexOf(FENCE);
    if (end >= 0) t = t.slice(0, end);
    t = t.trim();
  }
  return t;
}

function parseFindings(content) {
  const t = stripFences(content);
  let obj;
  try {
    obj = JSON.parse(t);
  } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("no JSON object in response");
    obj = JSON.parse(t.slice(a, b + 1));
  }
  const arr = Array.isArray(obj) ? obj : obj && Array.isArray(obj.findings) ? obj.findings : null;
  if (!arr) throw new Error("JSON has no findings array");
  return arr.filter((f) => f && typeof f === "object").map((f) => {
    let sev = String(f.severity ?? "").toLowerCase().trim();
    if (!SEVERITIES.includes(sev)) sev = sev.startsWith("crit") ? "high" : "low";
    let conf = Number(f.confidence);
    if (!Number.isFinite(conf)) conf = 0.5;
    if (conf > 1) conf = conf / 100;
    conf = Math.max(0, Math.min(1, conf));
    const cat = String(f.category ?? "").toLowerCase().trim();
    return {
      severity: sev,
      category: CATEGORIES.has(cat) ? cat : cat || "other",
      lines: String(f.lines ?? "").trim(),
      title: String(f.title ?? "").trim(),
      mechanism: String(f.mechanism ?? "").trim(),
      confidence: conf,
    };
  });
}

async function callModel(opts, rel, numbered, lineCount) {
  const body = {
    model: opts.model,
    temperature: 0.1,
    max_tokens: opts.maxTokens,
    chat_template_kwargs: { enable_thinking: false },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: "File: " + rel + " (" + lineCount + " lines)\n\n" + numbered },
    ],
  };
  const res = await fetch(opts.endpoint + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error("HTTP " + res.status + ": " + text.slice(0, 300));
  let json;
  try { json = JSON.parse(text); } catch { throw new Error("non-JSON HTTP body: " + text.slice(0, 200)); }
  const choice = json.choices && json.choices[0];
  if (!choice) throw new Error("response has no choices");
  return {
    content: choice.message?.content ?? "",
    finish_reason: choice.finish_reason ?? null,
    usage: json.usage ?? null,
  };
}

const sanitize = (rel) => rel.replace(/[\\/]+/g, "__").replace(/[^A-Za-z0-9._-]/g, "_");
const sha1 = (buf) => crypto.createHash("sha1").update(buf).digest("hex");

function loadResults(filesDir) {
  const out = new Map();
  if (!fs.existsSync(filesDir)) return out;
  for (const name of fs.readdirSync(filesDir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const r = JSON.parse(fs.readFileSync(path.join(filesDir, name), "utf8"));
      if (r && r.file) out.set(r.file, r);
    } catch { /* ignore corrupt result */ }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stage 2: tool-assisted skeptic verifier (read-only tools jailed to the repo root)
// ---------------------------------------------------------------------------
const MAX_TOOL_ROUNDS = 4;
const READ_CAP_LINES = 120;
const SEARCH_CAP = 25;
const TOOL_RESULT_CHARS = 8000;
const TEXT_EXT = new Set([...SOURCE_EXT, ".jsx", ".vue", ".json", ".md", ".mdx", ".yaml", ".yml", ".html", ".css", ".txt", ".toml", ".sh", ".ps1", ".bat", ".cmd", ".sql", ".c", ".h", ".cpp", ".java", ".cs", ".rb", ".php"]);
const VERDICTS = ["confirmed", "rejected", "uncertain"];

function isSecretPath(rel) {
  const base = rel.split("/").pop().toLowerCase();
  return /^\.env(\..*)?$/.test(base) || /\.(secret|pem|key|pfx|p12)$/.test(base) || /^id_(rsa|dsa|ed25519|ecdsa)/.test(base) || base === ".npmrc" || base === ".netrc" || base === "webhook.secret";
}

function globToRegex(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") { re += ".*"; i++; if (glob[i + 1] === "/") i++; } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^$(){}|[\]\\]/g, "\\$&");
  }
  return new RegExp(glob.includes("/") ? "^" + re + "$" : "(^|/)" + re + "$", "i");
}

class RepoTools {
  constructor(repoRoot, tracked) {
    this.root = repoRoot;
    this.tracked = tracked.map(toPosix);
    this.trackedSet = new Set(this.tracked);
    this.cache = new Map();
    this.cacheBytes = 0;
    this.maxFileBytes = 400 * 1024;
    this.cacheLimit = 96 * 1024 * 1024;
  }
  // Resolve a model-supplied path; throws unless it is a tracked, non-secret file that really lives inside the repo root.
  resolve(p) {
    if (typeof p !== "string" || !p.trim()) throw new Error("path is required");
    const given = p.trim().replace(/\\/g, "/");
    let abs = path.resolve(this.root, given);
    if (!isInside(abs, this.root) && given.startsWith("/")) abs = path.resolve(this.root, given.replace(/^\/+/, ""));
    if (!isInside(abs, this.root)) throw new Error("path escapes the repository root: " + p);
    const rel = toPosix(path.relative(this.root, abs));
    if (!rel || !this.trackedSet.has(rel)) throw new Error("not a tracked file in this repo: " + (rel || p));
    if (isSecretPath(rel)) throw new Error("refusing to read secret-like file: " + rel);
    let real;
    try { real = fs.realpathSync(abs); } catch { throw new Error("file not found: " + rel); }
    if (!isInside(real, this.root)) throw new Error("path escapes the repository root via symlink: " + p);
    return { abs: real, rel };
  }
  text(abs) {
    if (this.cache.has(abs)) return this.cache.get(abs);
    let t = null;
    try {
      const st = fs.statSync(abs);
      if (st.isFile() && st.size <= this.maxFileBytes) {
        const buf = fs.readFileSync(abs);
        if (!buf.includes(0)) t = buf.toString("utf8").replace(/\r\n/g, "\n");
      }
    } catch { t = null; }
    if (this.cacheBytes < this.cacheLimit) { this.cache.set(abs, t); this.cacheBytes += t ? t.length : 0; }
    return t;
  }
  read_file(args) {
    const { abs, rel } = this.resolve(args && args.path);
    const text = this.text(abs);
    if (text == null) throw new Error("file is binary or larger than " + this.maxFileBytes + " bytes: " + rel);
    const lines = text.split("\n");
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    const total = lines.length;
    let start = Math.floor(Number(args.start_line));
    if (!Number.isFinite(start) || start < 1) start = 1;
    let end = Math.floor(Number(args.end_line));
    if (!Number.isFinite(end) || end < start) end = start + READ_CAP_LINES - 1;
    end = Math.min(end, start + READ_CAP_LINES - 1, total);
    if (start > total) throw new Error(rel + " has only " + total + " lines");
    const out = [rel + " (lines " + start + "-" + end + " of " + total + (end - start + 1 >= READ_CAP_LINES ? "; max " + READ_CAP_LINES + " lines per call" : "") + ")"];
    for (let i = start; i <= end; i++) out.push(i + ": " + lines[i - 1]);
    return out.join("\n");
  }
  search_repo(args) {
    const q = args && typeof args.query === "string" ? args.query : "";
    if (!q.trim() || q.length > 200) throw new Error("query is required (max 200 chars)");
    let re;
    try { re = new RegExp(q, "i"); } catch { re = new RegExp(q.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&"), "i"); }
    const globRe = args.glob && typeof args.glob === "string" ? globToRegex(args.glob.trim()) : null;
    const hits = [];
    let more = false;
    outer: for (const rel of this.tracked) {
      if (globRe && !globRe.test(rel)) continue;
      if (!TEXT_EXT.has(path.posix.extname(rel).toLowerCase()) || isSecretPath(rel)) continue;
      let resolved;
      try { resolved = this.resolve(rel); } catch { continue; }
      const text = this.text(resolved.abs);
      if (text == null) continue;
      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i])) {
          if (hits.length >= SEARCH_CAP) { more = true; break outer; }
          hits.push(rel + ":" + (i + 1) + ": " + lines[i].trim().slice(0, 200));
        }
      }
    }
    if (!hits.length) return "no matches for " + JSON.stringify(q) + (args.glob ? " in " + args.glob : "");
    return hits.join("\n") + (more ? "\n(truncated at " + SEARCH_CAP + " matches; narrow the query or add a glob)" : "");
  }
  run(name, args) {
    try {
      if (name !== "read_file" && name !== "search_repo") throw new Error("unknown tool: " + name);
      const out = this[name](args || {});
      return out.length > TOOL_RESULT_CHARS ? out.slice(0, TOOL_RESULT_CHARS) + "\n[output truncated]" : out;
    } catch (err) {
      return "ERROR: " + String(err && err.message ? err.message : err);
    }
  }
}

const TOOL_DEFS = [
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read a tracked file in the repository (read-only). Returns numbered lines, at most " + READ_CAP_LINES + " per call.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Repo-relative path, e.g. src/argv.ts" },
          start_line: { type: "integer", description: "1-indexed first line (default 1)" },
          end_line: { type: "integer", description: "1-indexed last line (default start_line+119)" },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_repo",
      description: "Search tracked files for a regex or literal (case-insensitive). Returns up to " + SEARCH_CAP + " 'path:line: text' matches.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Regex or literal text, e.g. printHelp" },
          glob: { type: "string", description: "Optional path glob, e.g. src/**/*.ts" },
        },
        required: ["query"],
      },
    },
  },
];

const SKEPTIC_PROMPT = [
  "You are a ruthless bug-triage skeptic. Your job is to DISPROVE the candidate bug below.",
  "Use read_file and search_repo to check the exact lines, callers, and imported helpers. You MUST read the cited lines (and any helper they rely on) before answering.",
  "Reject any finding where the math is wrong, the guard is intentional, a helper handles it (e.g. process.exit), or the trigger is impossible.",
  "Only mark a finding 'confirmed' if you personally verified the code and can name a concrete input or interleaving that triggers wrong behavior. Use 'uncertain' if you cannot decide.",
  "If the trigger can only happen when callers misbehave, or you find yourself arguing that the claim is wrong or impractical, the verdict is 'rejected' (or 'uncertain'), never 'confirmed'. Do not re-evaluate inside the reason; decide first.",
  "Return ONLY strict JSON (no prose, no code fences): {\"trigger\": \"the concrete input or interleaving that makes the code misbehave, or 'none'\", \"verdict\": \"confirmed\" | \"rejected\" | \"uncertain\", \"verified_severity\": \"high\" | \"medium\" | \"low\", \"reason\": \"one concrete sentence citing exact file:line\", \"evidence_files\": [\"path\"]}",
].join("\n");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Retry transient server-side pressure (oMLX prefill memory guard, 429/5xx) with backoff.
async function withRetry(fn) {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(attempt); } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const transient = /HTTP (409|429|502|503|504)/.test(msg) || /HTTP (400|500).*(memory guard|prefill|overload|busy|loading|out of memory|invalid_tool_call|unrecoverable tool call)/i.test(msg) || /fetch failed|ECONN|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|socket|no choices|TimeoutError|aborted/i.test(msg);
      if (!transient || attempt >= 5 || (/Timeout|aborted/i.test(msg) && attempt >= 2)) throw err;
      console.log("  (transient server error, retry " + attempt + "/4 in " + 20 * attempt + "s: " + msg.slice(0, 90) + ")");
      await sleep(20000 * attempt);
    }
  }
}

async function postChat(opts, body) {
  return withRetry((attempt) => postChatOnce(opts, attempt > 1 ? { ...body, temperature: Math.min(0.7, 0.1 + 0.15 * (attempt - 1)) } : body));
}

async function postChatOnce(opts, body) {
  const res = await fetch(opts.endpoint + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error("HTTP " + res.status + ": " + text.slice(0, 300));
  let json;
  try { json = JSON.parse(text); } catch { throw new Error("non-JSON HTTP body: " + text.slice(0, 200)); }
  const choice = json.choices && json.choices[0];
  if (!choice) throw new Error("response has no choices");
  return choice;
}

const CONTRADICT = /(impossible|never (throw|happen|trigger|reach|fail)|cannot (happen|occur|be triggered)|not (a )?(real )?bug|claim .{0,60}(is |are )?(wrong|incorrect|off|inaccurate)|re-?evaluat|works as (intended|designed)|unreachable|in practice|never actually)/i;

function parseVerdict(content, finding) {
  const t = stripFences(content);
  let obj;
  try { obj = JSON.parse(t); } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("no JSON verdict in response");
    obj = JSON.parse(t.slice(a, b + 1));
  }
  if (!obj || typeof obj !== "object") throw new Error("verdict is not an object");
  let verdict = String(obj.verdict ?? "").toLowerCase().trim();
  if (!VERDICTS.includes(verdict)) verdict = "uncertain";
  let sev = String(obj.verified_severity ?? "").toLowerCase().trim();
  if (!SEVERITIES.includes(sev)) sev = finding.severity;
  const trigger = String(obj.trigger ?? "").trim().slice(0, 400);
  const reason = String(obj.reason ?? "").trim().slice(0, 600);
  let downgraded;
  if (verdict === "confirmed") {
    if (!trigger || /^(none|n\/a|no trigger|impossible|unknown|not applicable)\b/i.test(trigger)) downgraded = "confirmed without a concrete trigger";
    else if (CONTRADICT.test(reason) || CONTRADICT.test(trigger)) downgraded = "reason argues against the claim";
  }
  if (downgraded) verdict = "uncertain";
  return {
    verdict,
    ...(downgraded ? { downgraded_from: "confirmed", downgraded_because: downgraded } : {}),
    trigger,
    verified_severity: sev,
    reason,
    evidence_files: Array.isArray(obj.evidence_files) ? obj.evidence_files.filter((x) => typeof x === "string").slice(0, 8) : [],
  };
}

const SECOND_OPINION = [
  "",
  "SECOND OPINION: a first reviewer already CONFIRMED this finding. Be even harsher. Look specifically for intent: comments, naming, tests, docs, or surrounding design showing the behavior is deliberate, handled elsewhere, or harmless (for example a guard that exists on purpose because a single positional is ambiguous). If the behavior is deliberate or harmless, or no realistic caller can trigger it, answer 'rejected'. Confirm only if you can still name a concrete, realistic trigger after that search.",
].join("\n");

async function verifyFinding(opts, tools, file, finding, prior) {
  const start = Date.now();
  const messages = [
    { role: "system", content: prior ? SKEPTIC_PROMPT + SECOND_OPINION : SKEPTIC_PROMPT },
    {
      role: "user",
      content: [
        "Candidate bug from the Stage 1 scan (repo-relative paths; tools are read-only):",
        "File: " + file,
        "Lines: " + (finding.lines || "?"),
        "Claimed severity: " + finding.severity + " · category: " + finding.category + " · stage-1 confidence: " + finding.confidence.toFixed(2),
        "Title: " + finding.title,
        "Mechanism: " + finding.mechanism,
        ...(prior ? ["First reviewer's reason: " + prior.reason, "First reviewer's trigger: " + prior.trigger] : []),
        "",
        "Start by calling read_file on the cited lines (with ~20 lines of context). Then try to disprove it.",
      ].join("\n"),
    },
  ];
  let rounds = 0, toolCalls = 0, nudged = false, parseRetried = false, usageTokens = 0;
  const touched = new Set();
  for (let guard = 0; guard < 12; guard++) {
    const forceFinal = rounds >= MAX_TOOL_ROUNDS;
    const body = {
      model: opts.model,
      temperature: 0.1,
      max_tokens: opts.verifyMaxTokens,
      chat_template_kwargs: { enable_thinking: false },
      messages,
    };
    if (!forceFinal) { body.tools = TOOL_DEFS; body.tool_choice = "auto"; }
    const choice = await postChat(opts, body);
    const msg = choice.message || {};
    const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (calls.length && !forceFinal) {
      rounds++;
      messages.push({ role: "assistant", content: msg.content ?? "", tool_calls: calls });
      for (const c of calls) {
        const name = c.function && c.function.name;
        let args = {};
        try { args = JSON.parse((c.function && c.function.arguments) || "{}"); } catch { args = {}; }
        toolCalls++;
        if (args && typeof args.path === "string") touched.add(args.path);
        messages.push({ role: "tool", tool_call_id: c.id, content: tools.run(name, args) });
      }
      if (rounds >= MAX_TOOL_ROUNDS) messages.push({ role: "user", content: "Tool budget exhausted. Return ONLY the final strict JSON verdict object now." });
      continue;
    }
    const content = msg.content ?? "";
    if (toolCalls === 0 && !nudged && !forceFinal) {
      nudged = true;
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: "You have not inspected the source yet. Call read_file on the cited lines first, then answer." });
      continue;
    }
    try {
      const v = parseVerdict(content, finding);
      return { ...v, rounds, tool_calls: toolCalls, files_read: [...touched].slice(0, 12), model: opts.model, elapsed_ms: Date.now() - start, verified_at: new Date().toISOString() };
    } catch (err) {
      if (parseRetried) throw err;
      parseRetried = true;
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: "Return ONLY the strict JSON verdict object now: {\"verdict\":...,\"verified_severity\":...,\"reason\":...,\"evidence_files\":[...]}" });
      rounds = Math.max(rounds, MAX_TOOL_ROUNDS);
    }
  }
  throw new Error("verifier did not converge");
}

const isCandidate = (f, opts) => f.confidence >= opts.minConfidence;
const pendingFindings = (rec, opts) =>
  (rec.findings || []).filter((f) => isCandidate(f, opts) && (opts.reverify || !f.verification || f.verification.verdict === "error"));

function md(s) { return String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " "); }

function writeReport(opts, outDir, eligible, results, meta) {
  const T = FENCE.slice(0, 1);
  const rows = eligible.map((e) => results.get(e.rel)).filter(Boolean);
  const okRows = rows.filter((r) => r.status === "ok");
  const withFindings = rows.filter((r) => r.status === "ok" || r.status === "truncated");
  const errored = rows.filter((r) => r.status !== "ok" && r.status !== "truncated");
  const truncated = rows.filter((r) => r.status === "truncated");
  const all = [];
  for (const r of withFindings) for (const f of r.findings || []) all.push({ ...f, file: r.file });
  const cands = all.filter((f) => isCandidate(f, opts));
  const hidden = all.length - cands.length;
  const verified = cands.filter((f) => f.verification && f.verification.verdict !== "error");
  const confirmed = verified.filter((f) => f.verification.verdict === "confirmed");
  const uncertain = verified.filter((f) => f.verification.verdict === "uncertain");
  const rejected = verified.filter((f) => f.verification.verdict === "rejected");
  const unverified = cands.filter((f) => !f.verification || f.verification.verdict === "error");
  const rank = { high: 0, medium: 1, low: 2 };
  const sevOf = (f) => (f.verification && f.verification.verified_severity) || f.severity;
  const byRank = (a, b) => rank[sevOf(a)] - rank[sevOf(b)] || b.confidence - a.confidence || a.file.localeCompare(b.file);
  confirmed.sort(byRank); uncertain.sort(byRank); rejected.sort(byRank); unverified.sort(byRank);

  const L = [];
  L.push("# Bug sweep: " + meta.repoName, "");
  L.push("- Repo: " + T + meta.repoRoot + T + " (read-only)");
  L.push("- Model: " + T + opts.model + T + " @ " + T + opts.endpoint + T);
  L.push("- Generated: " + new Date().toString());
  L.push("- Eligible source files: " + eligible.length + " · scanned (ok): " + okRows.length + " · truncated: " + truncated.length + " · errored: " + errored.length + " · not yet scanned: " + (eligible.length - rows.length));
  L.push("- Stage 1 candidates (confidence >= " + opts.minConfidence + "): " + cands.length + " (" + hidden + " hidden below threshold)");
  L.push("- Stage 2 skeptic: **" + confirmed.length + " confirmed** · " + uncertain.length + " uncertain · " + rejected.length + " rejected · " + unverified.length + " awaiting verification");
  L.push("- Model time this run: " + (meta.runModelMs / 1000).toFixed(1) + "s · wall time this run: " + (meta.runWallMs / 1000).toFixed(1) + "s", "");

  const entry = (f, withVerdict) => {
    const v = f.verification;
    const out = [];
    out.push("#### " + (f.title || "(untitled)"));
    out.push("- File: " + T + f.file + T + " lines " + (f.lines || "?"));
    out.push("- Category: " + f.category + " · stage-1 severity: " + f.severity + (v && v.verified_severity && v.verified_severity !== f.severity ? " → verified: " + v.verified_severity : "") + " · stage-1 confidence: " + f.confidence.toFixed(2));
    out.push("- Mechanism: " + (f.mechanism || "(none given)"));
    if (withVerdict && v) out.push("- Skeptic (" + v.verdict + ", " + v.tool_calls + " tool call" + (v.tool_calls === 1 ? "" : "s") + "): " + (v.reason || "(no reason)") + (v.evidence_files && v.evidence_files.length ? " [evidence: " + v.evidence_files.join(", ") + "]" : ""));
    out.push("");
    return out;
  };
  const compact = (f) => "- " + T + f.file + T + ":" + (f.lines || "?") + " — " + (f.title || "(untitled)") + " (conf " + f.confidence.toFixed(2) + ")" + (f.verification && f.verification.reason ? " — _" + md(f.verification.reason) + "_" : "");

  L.push("## Confirmed bugs (" + confirmed.length + ")", "");
  if (!confirmed.length) L.push("_None confirmed yet._", "");
  for (const sev of SEVERITIES) {
    const group = confirmed.filter((f) => sevOf(f) === sev);
    if (!group.length) continue;
    L.push("### " + sev[0].toUpperCase() + sev.slice(1) + " (" + group.length + ")", "");
    for (const f of group) L.push(...entry(f, true));
  }
  if (unverified.length) {
    L.push("## " + (opts.verify || opts.verifyOnly ? "Awaiting skeptic verification" : "Unverified Stage 1 candidates") + " (" + unverified.length + ")", "");
    for (const sev of SEVERITIES) {
      const group = unverified.filter((f) => f.severity === sev);
      if (!group.length) continue;
      L.push("### " + sev[0].toUpperCase() + sev.slice(1) + " (" + group.length + ")", "");
      for (const f of group) L.push(...entry(f, false));
    }
  }
  L.push("## Other Stage 2 outcomes", "");
  L.push("<details><summary>Uncertain (" + uncertain.length + ")</summary>", "");
  for (const f of uncertain) L.push(compact(f));
  if (!uncertain.length) L.push("_None._");
  L.push("", "</details>", "");
  L.push("<details><summary>Rejected (" + rejected.length + ")</summary>", "");
  for (const f of rejected) L.push(compact(f));
  if (!rejected.length) L.push("_None._");
  L.push("", "</details>", "");

  L.push("## Files scanned", "");
  L.push("| # | File | Bytes | Lines | Findings (all / candidates / confirmed) | Time | Status |", "|---|---|---|---|---|---|---|");
  let i = 0;
  for (const e of eligible) {
    const r = results.get(e.rel);
    i++;
    if (!r) { L.push("| " + i + " | " + T + e.rel + T + " | " + e.size + " | | | | pending |"); continue; }
    const fs_ = r.findings || [];
    const n = fs_.length;
    const c = fs_.filter((f) => isCandidate(f, opts)).length;
    const cf = fs_.filter((f) => f.verification && f.verification.verdict === "confirmed").length;
    L.push("| " + i + " | " + T + e.rel + T + " | " + e.size + " | " + (r.lines ?? "") + " | " + (r.status === "ok" || r.status === "truncated" ? n + " / " + c + " / " + cf : "") + " | " + ((r.elapsed_ms ?? 0) / 1000).toFixed(1) + "s | " + r.status + (r.finish_reason && r.finish_reason !== "stop" ? " (" + r.finish_reason + ")" : "") + " |");
  }
  L.push("");

  L.push("## Skipped / errored", "");
  if (errored.length) {
    L.push("Errored files:", "");
    for (const r of errored) L.push("- " + T + r.file + T + ": " + md(r.error));
    L.push("");
  }
  const skippedCounts = {};
  for (const s of meta.skipped) skippedCounts[s.reason] = (skippedCounts[s.reason] || 0) + 1;
  L.push("Tracked source-like files skipped: " + meta.skipped.length + (meta.skipped.length ? " (" + Object.entries(skippedCounts).map(([k, v]) => k + ": " + v).join(", ") + ")" : ""));
  const oversize = meta.skipped.filter((s) => s.reason === "over-max-bytes");
  if (oversize.length) {
    L.push("", "Over --max-bytes (" + opts.maxBytes + "):");
    for (const s of oversize) L.push("- " + T + s.rel + T + " (" + s.size + " bytes)");
  }
  const otherSkipped = meta.skipped.filter((s) => s.reason !== "over-max-bytes" && !["skipped-dir", "test-file"].includes(s.reason));
  if (otherSkipped.length) {
    L.push("", "Other skipped:");
    for (const s of otherSkipped) L.push("- " + T + s.rel + T + " (" + s.reason + ")");
  }
  L.push("");
  fs.writeFileSync(path.join(outDir, "BUG_SWEEP.md"), L.join("\n"));

  const count = (sev) => confirmed.filter((f) => sevOf(f) === sev).length;
  const summary = {
    repo: meta.repoName, repoRoot: meta.repoRoot, generated_at: new Date().toISOString(), model: opts.model,
    eligible: eligible.length, scanned_ok: okRows.length, truncated: truncated.length, errored: errored.length,
    pending: eligible.length - rows.length, candidates: cands.length, hidden_below_threshold: hidden,
    confirmed: { high: count("high"), medium: count("medium"), low: count("low") },
    uncertain: uncertain.length, rejected: rejected.length, unverified: unverified.length,
    top_confirmed: confirmed.slice(0, 8).map((f) => ({ title: f.title, file: f.file, lines: f.lines, severity: sevOf(f), confidence: f.confidence, reason: f.verification.reason })),
  };
  fs.writeFileSync(path.join(outDir, "summary.json.tmp"), JSON.stringify(summary, null, 2));
  fs.renameSync(path.join(outDir, "summary.json.tmp"), path.join(outDir, "summary.json"));
}

function writeRec(filesDir, rec) {
  const dest = path.join(filesDir, sanitize(rec.file) + ".json");
  fs.writeFileSync(dest + ".tmp", JSON.stringify(rec, null, 2));
  fs.renameSync(dest + ".tmp", dest);
}

async function main() {
  process.env.GIT_OPTIONAL_LOCKS = "0"; // never let git touch the scanned repo's index
  const opts = parseArgs(process.argv.slice(2));
  const repoDir = path.resolve(opts.repoDir);
  if (!fs.existsSync(repoDir)) usage("repo dir not found: " + repoDir);
  const repoRoot = fs.realpathSync(execFileSync("git", ["-C", repoDir, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim());
  const here = path.dirname(fileURLToPath(import.meta.url));
  const outDir = path.resolve(opts.out ?? path.join(here, "runs", path.basename(repoRoot)));
  if (isInside(outDir, repoRoot)) usage("--out must not be inside the scanned repo (read-only): " + outDir);
  const filesDir = path.join(outDir, "files");

  const tracked = execFileSync("git", ["-C", repoRoot, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0").filter(Boolean);
  const eligible = [];
  const skipped = [];
  for (const rel of tracked) {
    const abs = path.join(repoRoot, rel);
    let st;
    try { st = fs.statSync(abs); } catch { skipped.push({ rel, size: 0, reason: "missing" }); continue; }
    if (!st.isFile()) continue;
    const reason = skipReason(rel, st.size, opts.maxBytes, opts.skipDirs ?? SKIP_DIRS);
    if (reason) { if (reason !== "not-source") skipped.push({ rel, size: st.size, reason }); continue; }
    eligible.push({ rel, abs, size: st.size });
  }
  if (opts.order === "size") {
    const inSrc = (r) => (r.startsWith("src/") ? 0 : 1);
    eligible.sort((a, b) => inSrc(a.rel) - inSrc(b.rel) || b.size - a.size || a.rel.localeCompare(b.rel));
  } else eligible.sort((a, b) => a.rel.localeCompare(b.rel));

  if (opts.dryRun) {
    console.log(JSON.stringify({ repo: path.basename(repoRoot), repoRoot: toPosix(repoRoot), eligible: eligible.length, eligibleBytes: eligible.reduce((s, e) => s + e.size, 0) }));
    return;
  }
  fs.mkdirSync(filesDir, { recursive: true });

  const results = loadResults(filesDir);
  const shaOf = (e) => sha1(fs.readFileSync(e.abs));
  const needsScan = (e) => {
    if (opts.verifyOnly) return false;
    const prev = results.get(e.rel);
    return !(opts.resume && prev && prev.status === "ok" && prev.sha1 === shaOf(e));
  };
  const needsVerify = (e) => {
    if (!opts.verify && !opts.verifyOnly) return false;
    const r = results.get(e.rel);
    return !!r && (r.status === "ok" || r.status === "truncated") && pendingFindings(r, opts).length > 0;
  };
  const queue = [];
  for (const e of eligible) {
    if (needsScan(e) || needsVerify(e)) queue.push(e);
    if (queue.length >= opts.limit) break;
  }

  const doVerify = opts.verify || opts.verifyOnly;
  const tools = doVerify ? new RepoTools(repoRoot, tracked) : null;
  console.log("bugsweep: " + repoRoot);
  console.log("eligible source files: " + eligible.length + " · to process this run: " + queue.length + (opts.resume ? " (resume)" : "") + (opts.verifyOnly ? " (verify-only)" : "") + " · stage2: " + (doVerify ? "on" : "off") + " · out: " + outDir);
  const t0 = Date.now();
  let modelMs = 0;
  let consecutiveFailures = 0;
  let aborted = false;
  const report = () => writeReport(opts, outDir, eligible, results, { repoName: path.basename(repoRoot), repoRoot: toPosix(repoRoot), skipped, runModelMs: modelMs, runWallMs: Date.now() - t0 });
  for (let k = 0; k < queue.length && !aborted; k++) {
    const e = queue[k];
    const tag = "[" + (k + 1) + "/" + queue.length + "] " + e.rel;
    let rec = results.get(e.rel);
    if (needsScan(e)) {
      const buf = fs.readFileSync(e.abs);
      const { count, numbered } = numberLines(buf.toString("utf8"));
      const start = Date.now();
      rec = { file: e.rel, sha1: sha1(buf), bytes: e.size, lines: count, model: opts.model, scanned_at: new Date().toISOString() };
      let raw = "";
      try {
        const r = await withRetry(() => callModel(opts, e.rel, numbered, count));
        raw = r.content;
        rec.finish_reason = r.finish_reason;
        rec.usage = r.usage;
        rec.findings = parseFindings(raw);
        rec.status = r.finish_reason === "length" ? "truncated" : "ok";
        if (rec.status === "truncated") rec.error = "model output hit max_tokens; findings may be incomplete";
      } catch (err) {
        const msg = String(err && err.message ? err.message : err);
        rec.status = err && (err.name === "TimeoutError" || err.name === "AbortError") ? "timeout" : /JSON|findings/.test(msg) ? "parse-error" : "error";
        rec.error = msg;
        rec.findings = rec.findings || [];
      }
      rec.elapsed_ms = Date.now() - start;
      modelMs += rec.elapsed_ms;
      if (raw) rec.raw = raw;
      writeRec(filesDir, rec);
      results.set(e.rel, rec);
      console.log(tag + " -> stage1 " + (rec.status === "ok" ? rec.findings.length + " finding" + (rec.findings.length === 1 ? "" : "s") : rec.status + ": " + rec.error) + " (" + (rec.elapsed_ms / 1000).toFixed(1) + "s)");
      if (rec.status === "error" || rec.status === "timeout") consecutiveFailures++; else consecutiveFailures = 0;
      if (consecutiveFailures >= 5) { aborted = true; console.error("aborting: 5 consecutive endpoint failures"); }
    }
    if (!aborted && doVerify && rec && (rec.status === "ok" || rec.status === "truncated")) {
      const pending = pendingFindings(rec, opts);
      const changed = rec.sha1 !== shaOf(e);
      for (const f of pending) {
        const vs = Date.now();
        try {
          f.verification = await verifyFinding(opts, tools, e.rel, f);
          if (f.verification.verdict === "confirmed" && opts.doubleCheck) {
            const first = f.verification;
            const second = await verifyFinding(opts, tools, e.rel, f, first);
            f.verification = { ...first, second_opinion: { verdict: second.verdict, reason: second.reason, trigger: second.trigger, tool_calls: second.tool_calls } };
            if (second.verdict !== "confirmed") {
              f.verification.verdict = "uncertain";
              f.verification.downgraded_from = "confirmed";
              f.verification.downgraded_because = "second skeptic pass " + second.verdict + ": " + second.reason;
              f.verification.reason = "First pass confirmed (" + first.reason + ") but second pass " + second.verdict + ": " + second.reason;
            }
            f.verification.elapsed_ms = Date.now() - vs;
          }
          if (changed) f.verification.source_changed = true;
          consecutiveFailures = 0;
          console.log(tag + " -> stage2 " + f.verification.verdict.toUpperCase() + " (" + f.verification.verified_severity + ") " + JSON.stringify(f.title) + " :: " + f.verification.reason);
        } catch (err) {
          const msg = String(err && err.message ? err.message : err);
          f.verification = { verdict: "error", error: msg, elapsed_ms: Date.now() - vs, verified_at: new Date().toISOString() };
          console.log(tag + " -> stage2 ERROR " + JSON.stringify(f.title) + " :: " + msg);
          if (/HTTP|fetch|timeout|abort|ECONN|ENOTFOUND|EAI_AGAIN/i.test(msg)) consecutiveFailures++;
          if (consecutiveFailures >= 5) { aborted = true; console.error("aborting: 5 consecutive endpoint failures"); }
        }
        modelMs += Date.now() - vs;
        rec.verified_at = new Date().toISOString();
        writeRec(filesDir, rec);
        if (aborted) break;
      }
    }
    report();
  }
  report();
  const done = eligible.filter((e) => results.get(e.rel)?.status === "ok").length;
  console.log("done: " + done + "/" + eligible.length + " eligible files scanned ok · report: " + path.join(outDir, "BUG_SWEEP.md"));
  if (aborted) process.exit(3);
}

main().catch((err) => { console.error(err); process.exit(1); });
