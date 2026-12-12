import fs from "node:fs";
import path from "node:path";
import { isInside } from "#lib/paths";

export { DEFAULT_SKIP_DIRS } from "#lib/defaults";

export class SweepError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "SweepError";
    this.status = status;
  }
}

export interface SweepRequest {
  mode: "repo" | "workspace";
  endpoint: string;
  model: string;
  target: string;
  skipDirs: string[];
  maxBytes: number;
  verify: boolean;
  doubleCheck: boolean;
  runsDir: string;
  engineDir: string;
}

function realDir(dir: string): string {
  return fs.realpathSync(dir);
}

export function buildSweepArgs(input: SweepRequest): string[] {
  if (input.mode !== "repo" && input.mode !== "workspace") throw new SweepError("Mode must be repo or workspace");
  let endpoint: URL;
  try {
    endpoint = new URL(input.endpoint.trim());
  } catch {
    throw new SweepError("Endpoint must be a valid URL");
  }
  if (endpoint.protocol !== "http:" && endpoint.protocol !== "https:") {
    throw new SweepError("Endpoint must be http or https");
  }
  const model = input.model.trim();
  if (!model || model.length > 200 || /[\r\n]/.test(model)) throw new SweepError("Model name is required");
  if (!Number.isFinite(input.maxBytes) || input.maxBytes < 1000 || input.maxBytes > 5_000_000) {
    throw new SweepError("max-bytes must be between 1000 and 5000000");
  }
  if (!input.target?.trim()) throw new SweepError("Path is required");
  const target = path.resolve(input.target.trim());
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    throw new SweepError("Path is not a directory: " + target);
  }
  const runsDir = path.resolve(input.runsDir);
  if (!fs.existsSync(runsDir) || !fs.statSync(runsDir).isDirectory()) {
    throw new SweepError("Runs directory is not available: " + runsDir);
  }
  const script = path.join(input.engineDir, input.mode === "repo" ? "bugsweep.mjs" : "sweep-all.mjs");
  if (!fs.existsSync(script)) throw new SweepError("Bundled engine is missing: " + script);

  const skipDirs: string[] = [];
  for (const raw of input.skipDirs ?? []) {
    const name = String(raw).trim();
    if (!name) continue;
    if (!/^[A-Za-z0-9._-]+$/.test(name) || name === "." || name === "..") {
      throw new SweepError("Skip folder must be a single folder name: " + raw);
    }
    skipDirs.push(name);
  }

  const endpointText = endpoint.toString().replace(/\/+$/, "");
  const maxBytes = String(Math.floor(input.maxBytes));

  if (input.mode === "repo") {
    if (!fs.existsSync(path.join(target, ".git"))) throw new SweepError("Repo path has no .git directory");
    const out = path.resolve(runsDir, path.basename(realDir(target)));
    if (isInside(out, realDir(target))) throw new SweepError("Refusing to write sweep output inside the scanned repo");
    const args = [
      script,
      target,
      "--endpoint",
      endpointText,
      "--model",
      model,
      "--max-bytes",
      maxBytes,
      "--resume",
      "--out",
      out,
      input.verify ? "--verify" : "--no-verify",
    ];
    if (!input.doubleCheck) args.push("--no-double-check");
    for (const dir of skipDirs) args.push("--skip-dir", dir);
    return args;
  }

  const args = [
    script,
    "--workspace",
    target,
    "--endpoint",
    endpointText,
    "--model",
    model,
    "--runs",
    realDir(runsDir),
    "--max-bytes",
    maxBytes,
  ];
  if (!input.verify) args.push("--no-verify");
  if (!input.doubleCheck) args.push("--no-double-check");
  for (const dir of skipDirs) args.push("--skip-dir", dir);
  return args;
}
