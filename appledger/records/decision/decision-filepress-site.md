---
format_version: 0.1.0
id: decision-filepress-site
kind: decision
title: Publish the public page with FilePress
record_status: active
created_at: 2026-12-12T20:32:00Z
updated_at: 2026-12-12T20:32:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations:
  - type: verified_by
    target: evidence-filepress-site
claims:
  - id: filepress-site-scripts
    statement: The public page is a FilePress site in site/, and the app repository delegates ship to it.
    basis: observed
    status: supported
    evidence_refs:
      - evidence-filepress-site
    scope:
      repository_id: repo-home
      limitations:
        - Scripts were written. The Cloudflare project and domain were not provisioned.
data:
  status: accepted
  choice: Use a nested FilePress site, the same shape as ollanet. Lease bugsweeper-site on port 5214. Root pnpm ship runs site ship. The intended Pages project is bugsweeper, production branch main, origin https://bugsweeper.dev. The review UI stays on 127.0.0.1:5213.
  rationale: The operator asked for a FilePress site like the sibling tools. The SvelteKit app remains the local reviewer. FilePress is the public page, not the sweep UI.
  alternatives:
    - No public page
    - Publish the SvelteKit app itself
  authority: Operator request on 2026-12-12
---

Do not run ship until the Pages project exists and bugsweeper.dev is the domain you want attached.
