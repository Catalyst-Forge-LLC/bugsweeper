# BugSweeper — context

Local-first two-stage bug sweeper for code already on disk. A zero-dependency Node engine scans a git repo, then a skeptic with jailed read-only tools tries to disprove every candidate. This repo is that engine plus a SvelteKit UI that reads an existing `runs/` directory.

## What it is for

An operator points the engine at a checkout and an OpenAI-compatible `/chat/completions` endpoint. Stage 1 asks for strict JSON findings. Stage 2 must call `read_file` and `search_repo` before it confirms anything. Both tools stay inside the repo root. The UI reviews `SUMMARY.md`, `overnight.log`, `sweep-state.json`, and each repo’s `summary.json` / `files/*.json`. It can start or stop a sweep it launched, and it stores triage notes only in `.bugsweeper-triage.json`.

## Shape

- **Engine:** `engine/bugsweep.mjs` (one repo) and `engine/sweep-all.mjs` (a workspace, two passes). Bins: `bugsweep`, `sweep-all`.
- **UI:** SvelteKit, Svelte 5, Vite, `adapter-node`. Routes: overview (`/`), findings, sweep, plus read APIs for snapshot, source, log, config, triage, and sweep control.
- **Package:** `bugsweeper@0.1.0`, MIT, pnpm, Node 20+. The npm tarball is the CLI (`engine/`). Do not run publish until asked.
- **Dev:** LocalSlip lease `bugsweeper`, port 5213, host `127.0.0.1`, `strictPort`.
- **Site:** FilePress in `site/`. Lease `bugsweeper-site`, port 5214. `pnpm ship` delegates to `site`. Pages project name `bugsweeper`, branch `main`. The project and `bugsweeper.dev` are not created yet.
- **Checks:** `pnpm check`, `pnpm test`, `pnpm verify` (check then test), `pnpm build`.

## Constraints that stay

- Scanned repositories are never modified.
- Secret-like paths (`.env`, keys, `.pem`, `.npmrc`, …) and `.git/` are refused.
- No database, accounts, or hosted app. Runs live on disk.
- The model endpoint is supplied by the operator. This repo does not ship a model.
- Do not run npm publish or `pnpm ship` until the operator asks.

## Record

Decisions and phase state live in `appledger/`. `CONTEXT_PROMPT.md` is the orientation. `TODO.md` is the short list. `.forgetrail/IDEAS.md` is the parking lot.
