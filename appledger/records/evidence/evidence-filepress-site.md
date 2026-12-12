---
format_version: 0.1.0
id: evidence-filepress-site
kind: evidence
title: FilePress site package and config
record_status: active
created_at: 2026-12-12T20:32:00Z
updated_at: 2026-12-12T20:32:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations: []
claims: []
data:
  evidence_kind: configuration
  repository_id: repo-home
  source: site/package.json
  result: site/package.json names bugsweeper-site, claims LocalSlip port 5214, and ships with wrangler pages deploy to project bugsweeper on branch main. filepress.config.ts sets the intended origin to https://bugsweeper.dev. The app repository package.json delegates pnpm ship to site.
  limitations:
    - The Pages project and the domain were not created or queried in this session.
    - Ship was not run.
---

The scripts are the sibling FilePress contract. Hosting resources are still pending.
