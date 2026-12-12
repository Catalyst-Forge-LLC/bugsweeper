---
format_version: 0.1.0
id: evidence-package
kind: evidence
title: Package is private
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
  evidence_kind: configuration
  repository_id: repo-home
  source: package.json
  result: name bugsweeper, version 0.1.0, private true. Bins are bugsweep and sweep-all. There is no license, homepage, or publish script.
  limitations:
    - The manifest was read locally. The npm registry was not queried.
---

The private flag is still set.
