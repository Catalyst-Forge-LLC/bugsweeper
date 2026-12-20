---
title: Catch real bugs with a local model that checks its own work.
description: Local-first two-stage bug sweeper. A Node engine proposes findings, a skeptic tries to disprove them, and a SvelteKit UI reads the run files on your machine.
order: 0
---

<section class="value-hero" aria-label="BugSweeper overview"><div class="value-intro"><p class="value-kind">CLI and a local review UI</p><h1 class="hero-phrased"><span class="hero-phrase">Catch real bugs with a local model</span> <span class="hero-phrase">that checks its own work.</span></h1><p class="value-lede">Point the engine at a git checkout and an OpenAI-compatible model endpoint. Stage 1 proposes findings. Stage 2 has to read the repo with jailed tools before it confirms anything. The UI only reads the run files.</p><div class="cta-row"><a class="cta cta-primary" href="#run-one-repo">Run one repo</a><a class="cta cta-secondary" href="/about">What stays local</a></div><p class="value-limit">Scanned repositories are not modified. The review UI binds to your machine. This site does not host a sweep.</p></div><figure class="value-proof"><figcaption>What a sweep writes</figcaption><p><strong>On disk</strong><br><code>SUMMARY.md</code>, <code>sweep-state.json</code>, and one JSON file per scanned source file.</p><div class="value-result"><p><strong>What you review</strong><br>Confirmed findings, with the skeptic’s trigger and a read-only source preview when the checkout is on this machine.</p></div><p class="value-note">The demo fixture in the repo is sample output, not a live scan of your code.</p></figure></section>

## Two stages

Stage 1 sends one numbered source file to your endpoint and asks for strict JSON: severity, category, lines, mechanism, confidence. Anything under the confidence threshold stays in the file result and stays out of the report totals.

Stage 2 is the skeptic. It must call `read_file` and `search_repo` before it confirms anything. Both tools stay inside the repo root. A finding is confirmed only with a concrete trigger. When the first pass confirms, a second opinion runs with a harsher prompt.

## Run one repo

Install the CLI from npm, then run it with your endpoint already running:

```bash
npm i -g bugsweeper
bugsweep <repoDir> --endpoint http://127.0.0.1:8000/v1 --model <name> --out runs/<repoName>
```

From a checkout of this repo, the same command is `pnpm bugsweep -- <repoDir> ...`.

`sweep-all` walks a workspace twice and refreshes `SUMMARY.md`. Pass `--out` or `--runs` so the files land where the UI is looking.

The local UI claims LocalSlip lease `bugsweeper` on port 5213:

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:5213`. With no runs directory, it loads the demo fixture.

## What the UI is for

Overview counts come from `SUMMARY.md`. Findings filter by verdict, severity, category, repo, and triage. The inspector shows the stage 1 mechanism, the skeptic’s trigger, and a source preview when `repoRoot` is on this machine. Triage notes are stored only in `.bugsweeper-triage.json`.

[About](/about) · [GitHub](https://github.com/Catalyst-Forge-LLC/bugsweeper)
