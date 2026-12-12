---
format_version: 0.1.0
id: decision-xfacts-scope
kind: decision
title: Label the app and its features only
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
  status: accepted
  choice: Write AppFacts and a FeatureFacts register. Do not invent ToolFacts, AgentFacts, ModelFacts, or SkillFacts.
  rationale: BugSweeper is an app with a CLI and a UI. It is not an MCP server, it does not ship an agent configuration or a skill, and the model is an endpoint the operator supplies.
  alternatives:
    - A ToolFacts file for the CLI
    - A ModelFacts file for whichever local model the operator last used
  authority: Operator request to apply the xFacts labels that fit
---

AppFacts describes the SvelteKit UI and the CLI. FeatureFacts confirms ten capabilities: the two commands and the review screens. ToolFacts, AgentFacts, ModelFacts, and SkillFacts were not created.
