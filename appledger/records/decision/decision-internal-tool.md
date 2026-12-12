---
format_version: 0.1.0
id: decision-internal-tool
kind: decision
title: Treat BugSweeper as an internal tool
record_status: active
created_at: 2026-12-12T20:20:00Z
updated_at: 2026-12-12T20:20:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations:
  - type: verified_by
    target: evidence-package
claims:
  - id: private-package
    statement: The package is private and has no public homepage.
    basis: declared
    status: supported
    evidence_refs:
      - evidence-package
    scope:
      repository_id: repo-home
      limitations:
        - package.json was read; npm was not queried
data:
  status: accepted
  choice: Classify BugSweeper as an internal tool. Leave the package private. Do not publish it and do not add a public site in this pass.
  rationale: It reviews checkouts on this machine for the operator. Init's product archetype was only the default.
  alternatives:
    - Public product with a site and an npm release
  authority: Operator request to catch the existing app up. Reclassify if a public release is wanted.
---

Phase 6 brand and launch work stays out until that classification changes.
