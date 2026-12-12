---
format_version: 0.1.0
id: evidence-readme
kind: evidence
title: README describes local run files
record_status: active
created_at: 2026-12-12T20:20:00Z
updated_at: 2026-12-12T20:20:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations: []
claims: []
data:
  evidence_kind: document
  repository_id: repo-home
  source: README.md
  result: The README says the UI reads SUMMARY.md, overnight.log, sweep-state.json, and per-repo JSON, and that the only write in that directory is the triage sidecar. Scanned repositories are not modified.
  limitations:
    - The README was read. A sweep was not run against a live model.
---

This is the product description already in the repo.
