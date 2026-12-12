# bugsweeper.dev

Public page for [BugSweeper](https://github.com/Catalyst-Forge-LLC/bugsweeper), built with [FilePress](https://getfilepress.com).

The review UI stays in the repository root and binds to `127.0.0.1:5213`. This folder is only the static site.

```bash
pnpm install
pnpm dev
pnpm build
```

If [LocalSlip](https://localslip.dev) is installed, `pnpm dev` claims lease `bugsweeper-site` on port **5214**, then starts FilePress. FilePress reads that lease. Do not pass `--port`.

## Deploy (Cloudflare Pages)

The ship command is ready. The Pages project and the custom domain were not created from this repo.

```bash
pnpm ship
# = pnpm build && wrangler pages deploy build --project-name=bugsweeper --branch main
```

From the app repository, `pnpm ship` runs that same site command.

| Setting | Value |
| --- | --- |
| Root directory | `site` |
| Build command | `pnpm install && pnpm build` |
| Output directory | `build` |
| Production branch | `main` |
| Node | 20+ |

Confirm the Cloudflare account and that the Pages project `bugsweeper` exists before the first ship. Attach **bugsweeper.dev** in the dashboard when that name is the one you want. `url` in `filepress.config.ts` is that intended origin. Scaffolding did not register the domain or deploy the site.
