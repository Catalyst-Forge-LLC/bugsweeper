---
title: About
description: BugSweeper is a local reviewer. The site is the public page. The sweep and the UI stay on your machine.
order: 1
---

BugSweeper is a local-first reviewer for code you already have on disk. The engine and the SvelteKit UI live in this repository. This site is the public page for that tool. It does not run a sweep and it does not store your repositories.

The CLI is [MIT](https://github.com/Catalyst-Forge-LLC/bugsweeper/blob/main/LICENSE). A sweep reads a git checkout and writes run files next to the engine, or wherever you pass `--out`. The only write inside a runs directory, besides those results, is the triage sidecar. Secret-like paths and `.git/` are refused.

The model is an OpenAI-compatible endpoint you supply. BugSweeper does not ship a model.

Built by [Catalyst Forge](https://www.catalystforge.com/). [GitHub](https://github.com/Catalyst-Forge-LLC/bugsweeper).
