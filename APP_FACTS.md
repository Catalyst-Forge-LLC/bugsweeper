---
app_facts_version: 0.1.0
name: BugSweeper
type: local web app and CLI
status: active
license: MIT
version: 0.1.1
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
  inputs_fingerprint: 4867e341df5c3d96
credits:
  generated_with: https://appfacts.dev
  built_by: "Catalyst Forge — https://www.catalystforge.com/"
---

# BugSweeper

`local web app and CLI` · **active** · MIT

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

[appfacts-label]: https://appfacts.dev/v#af1.eNo9kUFPwzAMhf9K5AOndhXXnhBDSBODA9tOCKG0NV22NIlip1U17b_jtmOnRM-f8_ycC_RQPmbgdIdQwnNqdwNiwAgZ8BgmzfpaWzVgpXQISrtGrbcbKRNrTiSArtn0KIo1NTqaet43-4Woz1BewGrXJt1Olb08uqujCSxATI7NbPzhG1ydSLTfKKMMPkoj7Hq0jG9mYtl7a1wranChg2sGDQax_7qAE_GJZvZExXnGg2ifqJvcOzuqiL3BQR020rfwC34DDxtV-y54h47pjvTmDrxgrwhjj3FeQIi-SZLaO1UlYxu4fmew3CRtkNQS9qfTTo74P7FEQOK7dS5zKhpdrR4e1GRFrGQfgk2jGDttZX5S0bIuSRwxeDLs4yjFI3Ogsihaw8dUraSrWGvWdiTOX31sMd9u10WVWrr96PUPVgWlog
