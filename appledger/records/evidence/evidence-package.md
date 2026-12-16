---
format_version: 0.1.0
id: evidence-package
kind: evidence
title: Package license and publish fields
record_status: active
created_at: 2026-12-12T20:20:00Z
updated_at: 2026-12-16T15:05:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations: []
claims: []
data:
  evidence_kind: configuration
  repository_id: repo-home
  source: package.json
  result: "name bugsweeper, version 0.1.0, private false, license MIT. Bins are bugsweep and sweep-all. Homepage is https://bugsweeper.dev. The files list is the engine, README, and LICENSE. There is no publish script."
  limitations:
    - The manifest was read locally. The npm registry was not queried.
---

The operator chose MIT, the same license as the sibling tools, and asked to publish to npm after the GitHub repo is public. Publish has not been run.
