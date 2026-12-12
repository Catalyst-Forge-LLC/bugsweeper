#!/usr/bin/env node
// sweep-all.mjs — overnight, resumable, READ-ONLY multi-repo bug sweep driver.
// Runs bugsweep.mjs (--max-bytes 48000 --resume --verify) over every eligible git repo in the workspace and
// refreshes runs/SUMMARY.md after every repo. All output goes under ./runs/. Scanned repos are never written.
// Usage: node sweep-all.mjs [--workspace Z:/workspace] [--endpoint URL] [--model NAME] [--pass1-limit 10] [--only a,b] [--plan]
//        [--runs <dir>] [--max-bytes 48000] [--skip-dir name] [--no-verify] [--no-double-check]
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
let RUNS = path.join(here, "runs");
const BUGSWEEP = path.join(here, "bugsweep.mjs");
const SKIP_EXACT = new Set(["mindcorp", "s3os", "savon", "s3os-next", "consilibots-room", "bugsweep", "suparagent"]);
const isSkipped = (name) => {
  const n = name.toLowerCase();
  return SKIP_EXACT.has(n) || n.startsWith("chilon") || n.startsWith(".") || n.startsWith("__");
};
const PRIORITY = ["ollanet", "consilibots"];

const args = process.argv.slice(2);
const opt = { workspace: "Z:/workspace", endpoint: "http://sams-macbook-pro:8000/v1", model: "Qwen4-35B-A3B-oQ4e-mtp", pass1Limit: 10, only: null, plan: false, maxBytes: 48000, skipDirs: [], verify: true, doubleCheck: true };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--workspace") opt.workspace = args[++i];
  else if (a === "--endpoint") opt.endpoint = args[++i];
  else if (a === "--model") opt.model = args[++i];
  else if (a === "--pass1-limit") opt.pass1Limit = Number(args[++i]);
  else if (a === "--only") opt.only = args[++i].split(",").map((s) => s.trim().toLowerCase());
  else if (a === "--plan") opt.plan = true;
  else if (a === "--runs") RUNS = path.resolve(args[++i]);
  else if (a === "--max-bytes") opt.maxBytes = Number(args[++i]);
  else if (a === "--skip-dir") opt.skipDirs.push(args[++i]);
  else if (a === "--no-verify") opt.verify = false;
  else if (a === "--verify") opt.verify = true;
  else if (a === "--no-double-check") opt.doubleCheck = false;
  else { console.error("unknown arg " + a); process.exit(2); }
}
opt.endpoint = opt.endpoint.replace(/\/+$/, "");
process.env.GIT_OPTIONAL_LOCKS = "0";

const log = (s) => console.log("[" + new Date().toLocaleString() + "] " + s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isInside = (child, parent) => { const rel = path.relative(parent, child); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };

function discover() {
  const out = [];
  for (const d of fs.readdirSync(opt.workspace, { withFileTypes: true })) {
    if (!d.isDirectory() || isSkipped(d.name)) continue;
    if (opt.only && !opt.only.includes(d.name.toLowerCase())) continue;
    const dir = path.join(opt.workspace, d.name);
    if (!fs.existsSync(path.join(dir, ".git"))) continue;
    out.push({ name: d.name, dir });
  }
  out.sort((a, b) => {
    const pa = PRIORITY.indexOf(a.name.toLowerCase()), pb = PRIORITY.indexOf(b.name.toLowerCase());
    return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return out;
}

function plan(repos) {
  const planned = [];
  for (const r of repos) {
    try {
      const o = execFileSync("node", bugsweepBaseArgs(r).concat(["--dry-run"]), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      const j = JSON.parse(o.trim().split("\n").pop());
      planned.push({ ...r, eligible: j.eligible, eligibleBytes: j.eligibleBytes });
    } catch (err) {
      log("skip " + r.name + ": cannot list files (" + String(err.message).split("\n")[0].slice(0, 120) + ")");
    }
  }
  return planned;
}

const statePath = path.join(RUNS, "sweep-state.json");
let state = { started_at: new Date().toISOString(), repos: {} };
try { state = { ...state, ...JSON.parse(fs.readFileSync(statePath, "utf8")) }; } catch { /* fresh */ }
const saveState = () => { fs.writeFileSync(statePath + ".tmp", JSON.stringify(state, null, 2)); fs.renameSync(statePath + ".tmp", statePath); };

function readSummary(name) {
  try { return JSON.parse(fs.readFileSync(path.join(RUNS, name, "summary.json"), "utf8")); } catch { return null; }
}
const fmt = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 3600) + "h" + String(Math.floor((s % 3600) / 60)).padStart(2, "0") + "m"; };

function writeSummary(repos, status) {
  const rank = { high: 0, medium: 1, low: 2 };
  const rows = [], top = [];
  let tot = { eligible: 0, scanned: 0, h: 0, m: 0, l: 0, unc: 0, rej: 0, ms: 0, pending: 0 };
  for (const r of repos) {
    const s = readSummary(r.name);
    const st = state.repos[r.name] || {};
    const ms = st.elapsed_ms || 0;
    if (!s) { rows.push("| " + r.name + " | " + r.eligible + " | 0 | " + r.eligible + " | – | – | – | – | " + fmt(ms) + " | " + (st.status || "queued") + " |"); tot.eligible += r.eligible; tot.pending += r.eligible; continue; }
    tot.eligible += s.eligible; tot.scanned += s.scanned_ok; tot.pending += s.pending + s.errored; tot.h += s.confirmed.high; tot.m += s.confirmed.medium; tot.l += s.confirmed.low; tot.unc += s.uncertain; tot.rej += s.rejected; tot.ms += ms;
    rows.push("| [" + r.name + "](" + r.name + "/BUG_SWEEP.md) | " + s.eligible + " | " + s.scanned_ok + " | " + (s.pending + s.errored) + " | " + s.confirmed.high + " / " + s.confirmed.medium + " / " + s.confirmed.low + " | " + s.uncertain + " | " + s.rejected + " | " + (s.unverified || 0) + " | " + fmt(ms) + " | " + (st.status || "") + " |");
    for (const t of s.top_confirmed || []) top.push({ repo: r.name, ...t });
  }
  top.sort((a, b) => rank[a.severity] - rank[b.severity] || b.confidence - a.confidence);
  const L = [];
  L.push("# Overnight bug sweep — morning dashboard", "");
  L.push("- Status: **" + status + "**");
  L.push("- Started: " + new Date(state.started_at).toLocaleString() + " · updated: " + new Date().toLocaleString());
  L.push("- Model: `" + opt.model + "` @ `" + opt.endpoint + "` · Stage 1 candidates (conf >= 0.65) → Stage 2 tool-assisted skeptic (+ second-opinion pass on confirmations)");
  L.push("- Read-only: no scanned repo is modified; all output lives under `" + RUNS + "`");
  L.push("- Totals: " + tot.scanned + " files scanned / " + tot.eligible + " eligible · **confirmed " + tot.h + " high / " + tot.m + " medium / " + tot.l + " low** · " + tot.unc + " uncertain · " + tot.rej + " rejected · " + fmt(tot.ms) + " model/wall time", "");
  L.push("| Repo | Eligible files | Scanned ok | Pending/errored | Confirmed H / M / L | Uncertain | Rejected | Unverified | Elapsed | Status |");
  L.push("|---|---|---|---|---|---|---|---|---|---|");
  L.push(...rows, "");
  L.push("## Top confirmed findings (all repos)", "");
  if (!top.length) L.push("_None confirmed yet._");
  for (const t of top.slice(0, 40)) L.push("- **" + t.severity.toUpperCase() + "** [" + t.repo + "](" + t.repo + "/BUG_SWEEP.md) `" + t.file + "`:" + (t.lines || "?") + " — " + t.title + " — _" + String(t.reason || "").replace(/\r?\n/g, " ") + "_");
  L.push("");
  fs.writeFileSync(path.join(RUNS, "SUMMARY.md.tmp"), L.join("\n"));
  fs.renameSync(path.join(RUNS, "SUMMARY.md.tmp"), path.join(RUNS, "SUMMARY.md"));
}

async function endpointUp() {
  try {
    const res = await fetch(opt.endpoint + "/models", { signal: AbortSignal.timeout(10000) });
    return res.ok;
  } catch { return false; }
}
async function waitForEndpoint() {
  let waited = false;
  while (!(await endpointUp())) { if (!waited) log("endpoint " + opt.endpoint + " unreachable; waiting…"); waited = true; await sleep(60000); }
  if (waited) log("endpoint is back");
}

let child = null;
function bugsweepBaseArgs(repo) {
  const a = [BUGSWEEP, repo.dir, "--endpoint", opt.endpoint, "--model", opt.model, "--max-bytes", String(opt.maxBytes)];
  for (const d of opt.skipDirs) a.push("--skip-dir", d);
  return a;
}
function runBugsweep(repo, limit) {
  return new Promise((resolve) => {
    const a = bugsweepBaseArgs(repo).concat(["--resume", "--out", path.join(RUNS, repo.name)]);
    a.push(opt.verify ? "--verify" : "--no-verify");
    if (!opt.doubleCheck) a.push("--no-double-check");
    if (limit) a.push("--limit", String(limit));
    child = spawn(process.execPath, a, { stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
    child.on("exit", (code) => { child = null; resolve(code ?? 1); });
    child.on("error", (err) => { log("spawn error: " + err.message); child = null; resolve(1); });
  });
}

function releaseLock() { try { fs.unlinkSync(path.join(RUNS, "sweep-all.lock")); } catch { /* ignore */ } }

async function main() {
  fs.mkdirSync(RUNS, { recursive: true });
  const repos0 = discover();
  if (opt.plan) {
    for (const r of plan(repos0)) console.log(r.name + "\t" + r.eligible + " files\t" + r.eligibleBytes + " bytes");
    console.log("skipped (by rule): " + fs.readdirSync(opt.workspace, { withFileTypes: true }).filter((d) => d.isDirectory() && isSkipped(d.name) && !d.name.startsWith(".") && !d.name.startsWith("__")).map((d) => d.name).join(", "));
    return;
  }
  const lock = path.join(RUNS, "sweep-all.lock");
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, "utf8").trim());
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch { /* stale */ }
    if (alive && pid !== process.pid) { console.error("another sweep-all is running (pid " + pid + ")"); process.exit(1); }
  }
  fs.writeFileSync(lock, String(process.pid));
  const stop = (sig) => { log("received " + sig + "; stopping"); if (child) child.kill(); releaseLock(); process.exit(130); };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("exit", releaseLock);

  log("sweep-all starting · workspace " + opt.workspace + " · endpoint " + opt.endpoint);
  const repos = plan(repos0).filter((r) => r.eligible > 0);
  log("queued " + repos.length + " repos with eligible files: " + repos.map((r) => r.name + "(" + r.eligible + ")").join(", "));
  if (!state.started_at) state.started_at = new Date().toISOString();
  saveState();
  const passes = [{ name: "pass 1 (breadth: up to " + opt.pass1Limit + " files/repo; ollanet+consilibots in full)", limit: opt.pass1Limit }, { name: "pass 2 (everything left)", limit: 0 }];
  for (const pass of passes) {
    for (const repo of repos) {
      const outDir = path.join(RUNS, repo.name);
      if (isInside(outDir, repo.dir) || !isInside(outDir, RUNS)) { log("refusing unsafe out dir for " + repo.name); continue; }
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
        await waitForEndpoint();
        const t0 = Date.now();
        const st = (state.repos[repo.name] ||= { elapsed_ms: 0 });
        st.status = "running " + pass.name;
        saveState();
        writeSummary(repos, "running — " + pass.name + " — " + repo.name);
        log("=== " + pass.name + " :: " + repo.name + " (attempt " + attempt + ") ===");
        const code = await runBugsweep(repo, PRIORITY.includes(repo.name.toLowerCase()) ? 0 : pass.limit);
        st.elapsed_ms += Date.now() - t0;
        st.status = code === 0 ? "ok (" + pass.name.split(" ")[0] + " " + pass.name.split(" ")[1] + ")" : "exit " + code;
        saveState();
        log("--- " + repo.name + " exit " + code + " in " + fmt(Date.now() - t0));
        ok = code === 0 || code === 1 || code === 2;
        if (code === 3) log("endpoint failures; will wait and retry " + repo.name);
        writeSummary(repos, "running — " + pass.name);
      }
    }
  }
  writeSummary(repos, "COMPLETE " + new Date().toLocaleString());
  log("sweep-all complete");
}

main().catch((err) => { console.error(err); releaseLock(); process.exit(1); });
