---
app_facts_version: 0.1.0
name: BugSweeper
type: local web app and CLI
status: active
license: UNKNOWN
version: 0.1.0
repository: https://github.com/Catalyst-Forge-LLC/bugsweeper
stack:
  language: TypeScript
  runtime: Node.js
  framework: SvelteKit
  tooling: pnpm
key_dependencies:
  - name: "@sveltejs/kit"
    purpose: Read-only review UI
    registry: npm
  - name: svelte
    purpose: UI components
    registry: npm
  - name: vite
    purpose: Dev server and production build
    registry: npm
build:
  package_manager: pnpm
  test: "svelte-kit sync && vitest run"
  compile: build script
generated:
  date: 2026-12-12
  generator: "appfacts-cli v0.1.0 (scaffold)"
  inputs_fingerprint: dc0d108d13758767
credits:
  generated_with: https://appfacts.dev
  built_by: "Catalyst Forge — https://www.catalystforge.com/"
---

# BugSweeper

`local web app and CLI` · **active** · UNKNOWN

Local-first two-stage AI bug sweeper. CLI engine plus a read-only SvelteKit UI. The engine has no npm dependencies.

**[Open visual label →][appfacts-label]**

[Repository](https://github.com/Catalyst-Forge-LLC/bugsweeper)

### Stack

| Layer | Choice |
| --- | --- |
| Language | TypeScript |
| Runtime | Node.js |
| Framework | SvelteKit |
| Tooling | pnpm |

### Key dependencies

- `@sveltejs/kit` (npm) — Read-only review UI
- `svelte` (npm) — UI components
- `vite` (npm) — Dev server and production build

### Build

- **Package Manager** — pnpm
- **Test** — svelte-kit sync && vitest run
- **Compile** — build script

---
*Generated with [AppFacts](https://appfacts.dev) · Built by [Catalyst Forge](https://www.catalystforge.com/) · [Visual label][appfacts-label]*

[appfacts-label]: https://appfacts.dev/v#af1.eNo9kUFrwzAMhf-K8WGnpGHXnMY6BqUlg3VlhzGGk2iuW8c2lpwQSv_7lKTryebpk_WefJG9LB8z6VQHspTPSe8HgABRZpLGMGnWN8qKAWqhQhDKtWK923AZSVFCBlRDpgdWrGnA4dRzqLbV22e1UM1ZlhdpldNJ6an6wQ_vm2gCMRCTIzMPr3wLqxOy9hvZzuAjN8p9D5ZgayaWvLfGaVaDC528ZrKFwBa-LtKx-IQze8LiPOOBtXdQbe6dHUWE3sAgDhvuW_gFv4GHjWh8F7wDR3hHenMHXqAXCLGHOC8hRN8mTu6dqJOxrbx-Z3K5cdrAqTnsT6ccH_HfMUcApPvonH0KHF0jHh7ENApJ8D4Ym6wYO21lflLgsi5OHCF4NOTjyMUjUcCyKLShY6pX3FWsFSk7IuWvPmrId7t1USeNt1-9_gHM86bo
