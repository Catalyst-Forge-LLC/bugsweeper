import { resolveRunsDir } from "#lib/server/config";
import { json } from "#lib/server/http";
import { SweepError } from "#lib/server/sweep-args";
import { startUiSweep, stopUiSweep, uiSweepState } from "#lib/server/sweep-manager";

export function GET() {
  return json(uiSweepState());
}

export async function POST({ request }: { request: Request }) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "Missing body" }, 400);
  const skipRaw = body.skipDirs;
  const skipDirs = typeof skipRaw === "string"
    ? skipRaw.split(",")
    : Array.isArray(skipRaw)
      ? skipRaw.map(String)
      : [];
  try {
    const state = startUiSweep({
      mode: body.mode === "workspace" ? "workspace" : "repo",
      endpoint: String(body.endpoint ?? ""),
      model: String(body.model ?? ""),
      target: String(body.target ?? ""),
      skipDirs,
      maxBytes: Number(body.maxBytes),
      verify: body.verify !== false,
      doubleCheck: body.doubleCheck !== false,
      runsDir: resolveRunsDir().dir,
    });
    return json(state);
  } catch (err) {
    const status = err instanceof SweepError ? err.status : 400;
    return json({ error: err instanceof Error ? err.message : "Could not start sweep" }, status);
  }
}

export function DELETE() {
  return json(stopUiSweep());
}
