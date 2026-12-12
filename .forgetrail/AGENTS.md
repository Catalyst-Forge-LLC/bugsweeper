# Agent guardrails (BugSweeper)

This file is for any coding agent that lands in this repo.

- BugSweeper is a local-first reviewer. The engine and the UI read a git repo or a `runs/` directory. They do not modify the repositories under review. The only write in a runs directory is `.bugsweeper-triage.json`.
- The project record is `appledger/`. Do not copy a ForgeTrail methodology tree into this repo.
- Use pnpm. The dev server claims LocalSlip lease `bugsweeper` on port 5213 and binds `127.0.0.1`.
- Do not publish to npm. The package stays `private`.
- Do not push unless the operator asks.
- Commit after substantive work. Use a plain message.
