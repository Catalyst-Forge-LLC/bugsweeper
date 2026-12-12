---
format_version: 0.1.0
id: decision-loopback-lease
kind: decision
title: Pin the dev server to a loopback LocalSlip lease
record_status: active
created_at: 2026-12-12T20:20:00Z
updated_at: 2026-12-12T20:20:00Z
recorded_by:
  id: cursor-agent
  type: agent
visibility: internal
relations:
  - type: verified_by
    target: evidence-lease
claims:
  - id: lease-5213
    statement: The bugsweeper lease is port 5213 on 127.0.0.1.
    basis: observed
    status: supported
    evidence_refs:
      - evidence-lease
    scope:
      repository_id: repo-home
      limitations:
        - The lease record was claimed in this session. The dev server was not left running.
data:
  status: accepted
  choice: Claim LocalSlip lease bugsweeper on port 5213 and bind Vite to 127.0.0.1 with strictPort. Read the port with localslip get. Do not add the localslip package as a dependency.
  rationale: The UI reads local repos and local run files. A named port keeps it off Vite's shared default. Loopback matches that boundary. The LocalHelm deck only lists apps that listen beyond loopback, and this app should not.
  alternatives:
    - Stay on Vite's default 5173
    - Bind 0.0.0.0 so the deck can open it
  authority: Operator request to use LocalSlip and LocalHelm
---

`pnpm dev` and `pnpm preview` claim the lease, then start Vite.
