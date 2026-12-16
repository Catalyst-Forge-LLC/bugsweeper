---
format_version: 0.1.0
id: decision-internal-tool
kind: decision
title: Treat BugSweeper as an internal tool
record_status: active
created_at: 2026-12-12T20:20:00Z
updated_at: 2026-12-16T15:05:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations:
  - type: verified_by
    target: evidence-package
claims:
  - id: private-package
    statement: The package is MIT, is not marked private, and names https://bugsweeper.dev as its homepage.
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
  choice: License the package MIT. Publish it to npm only when the operator asks, after the GitHub repo is public. The sweep and the review UI stay on the machine. The public page is the FilePress site.
  rationale: Sibling tools use MIT. The operator will make the repository public and then publish the CLI to npm. The sweep still runs locally.
  alternatives:
    - Public product with a site and an npm release
  authority: Operator on 2026-12-16. MIT, a public repository, then npm. Do not publish in this pass.
---

npm publish and pnpm ship wait for an explicit ask. The public page is recorded in decision-filepress-site.
