# BugSweeper

Local-first, strictly read-only two-stage AI bug sweeper and web dashboard for code you already have on disk—built for real, fast-moving, and AI-assisted workspaces using your own local OpenAI-compatible models (such as oMLX or Ollama). Instead of dumping noisy single-pass LLM lint, a zero-dependency Node engine scans one repo or an entire workspace, then a tool-assisted skeptic (jailed read-only to tracked files, with a harsher devil's-advocate second-opinion pass) inspects callers, tests, and surrounding code to demand a concrete trigger and throw out false positives before anything reaches your screen. This repo packages that engine alongside a SvelteKit UI that reads an existing `runs/` directory without migrating it and without ever writing into the repos under review.

## Quickstart

```bash
pnpm install
pnpm dev
```

`pnpm dev` claims the LocalSlip lease `bugsweeper` on port **5213** and Vite binds `127.0.0.1` with `strictPort`. If LocalSlip is not installed, the same port is the fallback. Open `http://127.0.0.1:5213`. With no `BUGSWEEPER_RUNS_DIR` and no `./runs` directory, the UI loads `fixtures/demo-runs`, including a tiny `widgetkit` checkout so one finding can show a source preview.

Point the UI at a real sweep:

```bash
BUGSWEEPER_RUNS_DIR=/absolute/path/to/runs pnpm dev
```

A Windows path such as `C:\path\to\bugsweeper\runs` works as-is. The app only reads `SUMMARY.md`, `overnight.log`, `sweep-state.json`, and `runs/<repo>/summary.json` plus `runs/<repo>/files/*.json`. The only file it writes in that directory is `.bugsweeper-triage.json` (triage notes). Scanned repositories are never modified.

The header has a runs-directory field if you want to switch without restarting. **Default** clears that choice and goes back to the env var, then `./runs`, then the demo fixture. **Pause** stops the 2.5s refresh.

Production build:

```bash
pnpm build
pnpm start
```

## CLI

Install the CLI from npm. Node 20 or newer is required:

```bash
npm i -g bugsweeper
bugsweep <repoDir> --endpoint http://127.0.0.1:8000/v1 --model <name> --out runs/<repoName>
sweep-all --workspace <dir> --endpoint http://127.0.0.1:8000/v1 --model <name> --runs runs
```

Without installing, use `npx -p bugsweeper bugsweep`. From a checkout of this repo, the same commands run through pnpm:

```bash
pnpm bugsweep -- <repoDir> --endpoint http://127.0.0.1:8000/v1 --model <name> --out runs/<repoName>
pnpm sweep-all -- --workspace <dir> --endpoint http://127.0.0.1:8000/v1 --model <name> --runs runs
```

`bugsweep` is stage 1 plus the skeptic for one repo. `sweep-all` walks a workspace twice (a breadth pass, then whatever is left) and refreshes `SUMMARY.md`. It defaults to the current directory and `http://127.0.0.1:8000/v1`, and it requires `--model`. Both commands default to writing next to the engine scripts; pass `--out` / `--runs` so the files land where the UI is looking. `--skip-dir <name>` may be repeated. When it is present, that list replaces the built-in skip set (`test`, `tests`, `__tests__`, `dist`, `build`, `node_modules`, `coverage`, `vendor`, `.git`).

The UI can start either command. **Stop** signals only that child process. An overnight sweep started outside the UI is left alone; its log is still tailed from `overnight.log`.

## How the two stages work

Stage 1 sends one numbered source file to an OpenAI-compatible `/chat/completions` endpoint and asks for strict JSON findings (severity, category, lines, mechanism, confidence). Anything under the confidence threshold (default 0.65) stays in the file result but is hidden from the report totals.

Stage 2 is a skeptic. It must call `read_file` and `search_repo` before it confirms anything. Both tools are jailed to the repo root: the path has to be a tracked file, symlinks are resolved, and secret-like paths (`.env`, keys, `.pem`, `.npmrc`, …) are refused. A finding is `confirmed` only with a concrete trigger. Contradictions are downgraded to `uncertain`. When the first pass confirms, a second opinion runs with a harsher prompt. If that pass does not also confirm, the verdict is downgraded and `downgraded_from` is recorded.

Transient endpoint failures (429, 5xx, oMLX memory-guard responses, connection resets) are retried with backoff inside the engine.

## UI

- **Overview** — repos scanned and queued, files scanned and eligible, confirmed high/medium/low, uncertain, rejected, and the sweep status from `SUMMARY.md`. The repo table sorts and links into findings.
- **Findings** — filter by verdict (default `confirmed`), severity, category, repo, triage, minimum confidence, and text. Sort is high → medium → low, then confidence.
- **Inspector** — stage 1 mechanism, stage 2 trigger / reason / evidence, second opinion, and a read-only source preview (±15 lines) when `repoRoot` exists locally. Copy a bug prompt or Markdown for another coding agent. Triage (`open`, `fixed`, `wontfix`, `false-positive`) is stored only in the sidecar.
- **Sweep** — start or stop a UI-launched run, and tail `overnight.log` or that run’s output.

Source preview uses the same jail as the skeptic: resolved real paths must stay inside `repoRoot`, `..` is rejected, and `.git/` plus secret-like files are not read. If the recorded root is not on this machine, the panel says so instead of guessing.

## Site

The public page is a FilePress site in `site/`. It does not run a sweep.

```bash
pnpm site:dev
pnpm site:build
```

`pnpm site:dev` claims LocalSlip lease `bugsweeper-site` on port **5214**. `pnpm ship` builds that site and uploads it to Cloudflare Pages project `bugsweeper` on branch `main`. The site is live at `https://bugsweeper.dev`.

## Checks

```bash
pnpm check
pnpm test
pnpm verify
pnpm build
```

`pnpm verify` runs check, then test.

## xFacts labels

- **AppFacts:** [viewer](https://appfacts.dev/v#af1.eNo9kUFPwzAMhf9K5AOndhXXnhBDSBODA9tOCKG0NV22NIlip1U17b_jtmOnRM-f8_ycC_RQPmbgdIdQwnNqdwNiwAgZ8BgmzfpaWzVgpXQISrtGrbcbKRNrTiSArtn0KIo1NTqaet43-4Woz1BewGrXJt1Olb08uqujCSxATI7NbPzhG1ydSLTfKKMMPkoj7Hq0jG9mYtl7a1wranChg2sGDQax_7qAE_GJZvZExXnGg2ifqJvcOzuqiL3BQR020rfwC34DDxtV-y54h47pjvTmDrxgrwhjj3FeQIi-SZLaO1UlYxu4fmew3CRtkNQS9qfTTo74P7FEQOK7dS5zKhpdrR4e1GRFrGQfgk2jGDttZX5S0bIuSRwxeDLs4yjFI3Ogsihaw8dUraSrWGvWdiTOX31sMd9u10WVWrr96PUPVgWlog) · [raw](APP_FACTS.md)
- **FeatureFacts:** [FEATURE_FACTS.md](FEATURE_FACTS.md) — the two commands and the review screens.

## License

[MIT](LICENSE). Copyright 2026 Catalyst Forge LLC.

ToolFacts, AgentFacts, SkillFacts, and ModelFacts do not apply. This is not an MCP server, it does not ship an agent config or a skill, and the model endpoint is one the operator supplies.
