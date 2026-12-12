---
format_version: 0.1.0
id: evidence-lease
kind: evidence
title: LocalSlip claim for bugsweeper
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
  evidence_kind: runtime_observation
  repository_id: repo-home
  source: package.json
  result: localslip claim bugsweeper --port 5213 recorded 5213 on 127.0.0.1. localslip get bugsweeper printed 5213.
  limitations:
    - The lease lives in the operator's LocalSlip home, not in this repo. Another process can still bind the port.
---

The claim is a record, not an operating-system reservation.
