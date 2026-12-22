---
title: About
description: BugSweeper is a local reviewer. The site is the public page. The sweep and the UI stay on your machine.
order: 1
---

BugSweeper is a local-first reviewer for code you already have on disk. The engine and the SvelteKit UI live in this repository. This site is the public page for that tool.

The CLI is [MIT](https://github.com/Catalyst-Forge-LLC/bugsweeper/blob/main/LICENSE). A sweep reads a git checkout and writes run files next to the engine, or wherever you pass `--out`. The only write inside a runs directory, besides those results, is the triage sidecar. Secret-like paths and `.git/` are refused.

## What it is not

- Not a staleness or doc-rot scanner. [Evergreener](https://evergreener.dev/), its sibling, asks whether dependencies, docs, and approaches are still current
- Not a hosted service, and not a GitHub App. This site does not run sweeps or store repositories
- Not a writer. It does not patch, commit, or open pull requests
- Not a bundled model. You supply the OpenAI-compatible endpoint
- Not a linter, typechecker, or test suite. It looks for bugs that get past mechanical checks

Built by [Catalyst Forge](https://catalystforge.com/tools/). [GitHub](https://github.com/Catalyst-Forge-LLC/bugsweeper).
