---
title: Catch real bugs with a local model that checks its own work.
description: Local-first two-stage bug sweeper. A Node engine proposes findings, a skeptic tries to disprove them, and a SvelteKit UI reads the run files on your machine.
order: 0
---

<section class="stage" data-scene="skeptic" aria-label="BugSweeper overview">
<img class="beetle" src="/art/beetle.webp" alt="" width="1257" height="1285">
<div class="copy">
<h1>Catch real bugs with a local model that checks its own work.</h1>
<p class="lede">First it proposes findings. Then a skeptic has to read your code before it confirms anything. It runs on your machine and never edits your repo.</p>
<a class="cta" href="#run-one-repo">Run one repo</a>
</div>
<div>
<div class="stages">
<div class="switch" role="group" aria-label="Stage"><button type="button" data-set="suspects" aria-pressed="false">Stage 1: suspects</button><button type="button" data-set="skeptic" aria-pressed="true">Stage 2: skeptic</button></div>
<p aria-live="polite"><span data-when="suspects" hidden>Four suspects. None confirmed yet.</span><span data-when="skeptic">Two hold up and get pinned.</span></p>
</div>
<ul class="suspects">
<li class="real"><strong>javascript: links go straight into href</strong><span class="where">render.ts, line 32</span><p><span data-when="suspects" hidden>It puts the link in the page without checking it.</span><span data-when="skeptic">A script link in the input runs when someone clicks it.</span></p><b><span data-when="suspects" hidden>Suspect</span><span data-when="skeptic">Confirmed, high</span></b></li>
<li class="real"><strong>listJobs crashes when updated_at is missing</strong><span class="where">jobs.ts, line 24</span><p><span data-when="suspects" hidden>It sorts by a date that may not be there.</span><span data-when="skeptic">One entry without a date throws and the whole list fails.</span></p><b><span data-when="suspects" hidden>Suspect</span><span data-when="skeptic">Confirmed, medium</span></b></li>
<li class="unsure"><strong>clipLabel drops the last kept character</strong><span class="where">pad.ts, line 24</span><p><span data-when="suspects" hidden>Labels that differ only at the end would look the same.</span><span data-when="skeptic">The cut is on purpose, for a fixed-width column.</span></p><b><span data-when="suspects" hidden>Suspect</span><span data-when="skeptic">Uncertain</span></b></li>
<li class="wrong"><strong>indexLabel is off by one</strong><span class="where">pad.ts, line 29</span><p><span data-when="suspects" hidden>Counted rows would start at 0.</span><span data-when="skeptic">The caller already skips row 0, so the numbers are right.</span></p><b><span data-when="suspects" hidden>Suspect</span><span data-when="skeptic">Rejected</span></b></li>
</ul>
</div>
</section>

Point the engine at a git checkout and an OpenAI-compatible model endpoint. The review UI binds to your machine and only reads the run files. This site does not host a sweep. The four findings above come from the demo fixture in the repo, not a live scan of your code.

A sweep writes `SUMMARY.md`, `sweep-state.json`, and one JSON file per scanned source file.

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

<script src="/scene.js" defer></script>
