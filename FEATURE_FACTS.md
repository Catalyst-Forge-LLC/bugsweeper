---
feature_facts_version: 0.2.0
mode: map-backed
audience: internal
name: BugSweeper
type: typescript-node
status: experimental
selection_state: curated
features:
  - id: cmd-bugsweep
    name: Sweep one repo
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: partial
    tests: unknown
    evidence_state: current
  - id: cmd-sweep-all
    name: Sweep a workspace
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: partial
    tests: unknown
    evidence_state: current
  - id: route-home
    name: Overview
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: unknown
    evidence_state: current
  - id: route-findings
    name: Findings
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: partial
    evidence_state: current
  - id: route-source
    name: Source preview
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: partial
    evidence_state: current
  - id: route-triage
    name: Triage notes
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: partial
    evidence_state: current
  - id: route-sweep
    name: Sweep control
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: unknown
    evidence_state: current
  - id: route-log
    name: Sweep log
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: unknown
    evidence_state: current
  - id: route-config
    name: Runs directory
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: unknown
    evidence_state: current
  - id: route-snapshot
    name: Run snapshot
    lifecycle: implemented
    availability: unknown
    conditions: []
    maturity: unknown
    documentation: unknown
    tests: unknown
    evidence_state: current
basis:
  kind: registry
  summary: Curated capabilities within the declared survey and publication scope.
map: .featurefacts/FEATURES.md
generated:
  date: 2026-12-12
  generator: featurefacts
  generator_version: 0.2.7
  projection_fingerprint: bcab95299fce51b8bafde9e8c0a6c42fc9d263ec3c4d54f67efd3f231b8f8bff
counts:
  scope: eligible-confirmed-active
  registered: 10
  selected: 10
  unlabeled: 0
assessments:
  docs:
    eligible: 10
    assessed: 0
    with_links: 0
    without_links: 0
    partial: 2
    unassessed: 8
    not_applicable: 0
    undisclosed: 0
  tests:
    eligible: 10
    assessed: 0
    with_links: 0
    without_links: 0
    partial: 3
    unassessed: 7
    not_applicable: 0
    undisclosed: 0
---

# Feature Facts: BugSweeper

What can this product do?

| Feature | Lifecycle | Availability | Maturity | Documentation | Tests | Evidence |
|---|---|---|---|---|---|---|
| Sweep one repo | implemented | unknown | unknown | partial | unknown | current |
| Sweep a workspace | implemented | unknown | unknown | partial | unknown | current |
| Overview | implemented | unknown | unknown | unknown | unknown | current |
| Findings | implemented | unknown | unknown | unknown | partial | current |
| Source preview | implemented | unknown | unknown | unknown | partial | current |
| Triage notes | implemented | unknown | unknown | unknown | partial | current |
| Sweep control | implemented | unknown | unknown | unknown | unknown | current |
| Sweep log | implemented | unknown | unknown | unknown | unknown | current |
| Runs directory | implemented | unknown | unknown | unknown | unknown | current |
| Run snapshot | implemented | unknown | unknown | unknown | unknown | current |

Within the eligible confirmed scope: 10 registered, 10 selected, and 0 not selected.

Docs: no capability is fully assessed. Of 10 eligible capabilities, 2 are partially assessed and 8 are unassessed.
Tests: no capability is fully assessed. Of 10 eligible capabilities, 3 are partially assessed and 7 are unassessed.

Linked evidence is not a claim that tests pass or documentation is adequate.

[Open the feature register](.featurefacts/FEATURES.md)
