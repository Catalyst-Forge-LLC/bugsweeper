---
format_version: 0.1.0
id: decision-local-runs
kind: decision
title: Keep sweeps in local files
record_status: active
created_at: 2026-12-12T20:20:00Z
updated_at: 2026-12-12T20:20:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations:
  - type: verified_by
    target: evidence-readme
claims:
  - id: local-runs
    statement: The UI reads a runs directory on disk and does not use a database.
    basis: declared
    status: supported
    evidence_refs:
      - evidence-readme
    scope:
      repository_id: repo-home
      limitations:
        - Read from the README and route layout, not from a live sweep
data:
  status: accepted
  choice: Keep run output, triage notes, and demo fixtures on disk. Do not add a database or accounts.
  rationale: The app already works by reading SUMMARY.md, sweep-state.json, and per-repo JSON. A database would change a tool that is meant to stay local.
  alternatives:
    - PocketBase or another hosted store
  authority: Operator request to catch the existing app up, plus the behavior already in the repo
---

The existing app is the decision. This record keeps it.
