import fs from "node:fs";
import path from "node:path";
import { isInside, toPosix } from "#lib/paths";
import type { SourcePreview } from "#lib/types";
import { projectRoot } from "./config";

const CONTEXT = 15;
const MAX_FILE_BYTES = 1_500_000;
const MAX_LINE_CHARS = 4000;

export function isSecretPath(rel: string): boolean {
  const base = rel.split("/").pop()?.toLowerCase() ?? "";
  return (
    /^\.env(\..*)?$/.test(base) ||
    /\.(secret|pem|key|pfx|p12)$/.test(base) ||
    /^id_(rsa|dsa|ed25519|ecdsa)/.test(base) ||
    base === ".npmrc" ||
    base === ".netrc" ||
    base === "webhook.secret"
  );
}

export function isGitPath(rel: string): boolean {
  return rel.split("/").some((part) => part === ".git");
}

export function parseLineRange(spec: string): { start: number; end: number } | null {
  const match = String(spec ?? "")
    .trim()
    .match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : start;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) return null;
  if (end - start > 500) return { start, end: start + 500 };
  return { start, end };
}

function unavailable(reason: string): SourcePreview {
  return { available: false, reason };
}

/** Resolve a recorded repoRoot to a local directory, or null when it is not on this machine. */
export function locateRepoRoot(recorded: string | null | undefined): string | null {
  if (!recorded) return null;
  const trimmed = recorded.trim();
  if (!trimmed || trimmed.includes("\0")) return null;
  const windowsAbs = path.win32.isAbsolute(trimmed) && !path.posix.isAbsolute(trimmed);
  if (windowsAbs && process.platform !== "win32") return null;
  const candidates = path.isAbsolute(trimmed) || windowsAbs
    ? [trimmed]
    : [path.resolve(process.cwd(), trimmed), path.resolve(projectRoot(), trimmed)];
  for (const candidate of candidates) {
    try {
      const real = fs.realpathSync(candidate);
      if (fs.statSync(real).isDirectory()) return real;
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

export function readSourcePreview(
  repoRoot: string | null | undefined,
  relFile: string,
  lineSpec: string,
  context = CONTEXT,
): SourcePreview {
  const root = locateRepoRoot(repoRoot);
  if (!root) {
    const where = repoRoot?.trim() ? repoRoot.trim() : "nothing recorded";
    return unavailable(`Repo root is not available locally (${where}).`);
  }

  if (typeof relFile !== "string" || !relFile.trim()) return unavailable("Missing file path.");
  if (relFile.includes("\0")) return unavailable("Refusing to read this path.");
  const given = relFile.trim().replace(/\\/g, "/");
  if (path.posix.isAbsolute(given) || path.win32.isAbsolute(given)) return unavailable("Absolute paths are not allowed.");
  if (given.split("/").some((part) => part === "..")) return unavailable("Path traversal is not allowed.");
  if (isGitPath(given) || isSecretPath(given)) return unavailable("Refusing to read secret or git metadata.");

  const abs = path.resolve(root, given);
  if (!isInside(abs, root)) return unavailable("Path escapes the repository root.");

  let realFile: string;
  try {
    if (!fs.existsSync(abs)) return unavailable("File not found in the repo root.");
    realFile = fs.realpathSync(abs);
  } catch {
    return unavailable("File not found in the repo root.");
  }
  if (!isInside(realFile, root)) return unavailable("Path escapes the repository root via symlink.");

  const rel = toPosix(path.relative(root, realFile));
  if (!rel || isGitPath(rel) || isSecretPath(rel)) return unavailable("Refusing to read secret or git metadata.");

  let text: string;
  try {
    const stat = fs.statSync(realFile);
    if (!stat.isFile()) return unavailable("Not a file.");
    if (stat.size > MAX_FILE_BYTES) return unavailable("File is too large to preview.");
    const buf = fs.readFileSync(realFile);
    if (buf.includes(0)) return unavailable("Binary files are not previewed.");
    text = buf.toString("utf8").replace(/\r\n/g, "\n");
  } catch {
    return unavailable("Could not read the file.");
  }

  const all = text.split("\n");
  if (all.length && all[all.length - 1] === "") all.pop();
  const range = parseLineRange(lineSpec);
  const targetStart = range?.start ?? 1;
  const targetEnd = range?.end ?? (range ? range.start : Math.min(all.length, 1));
  const start = Math.max(1, targetStart - context);
  const end = Math.min(all.length, Math.max(targetEnd, targetStart) + context);
  const lines = [];
  for (let n = start; n <= end; n++) {
    const raw = all[n - 1] ?? "";
    lines.push({
      n,
      text: raw.length > MAX_LINE_CHARS ? raw.slice(0, MAX_LINE_CHARS) + "…" : raw,
      hit: n >= targetStart && n <= targetEnd && n <= all.length,
    });
  }
  return {
    available: true,
    file: rel,
    start,
    end,
    targetStart,
    targetEnd,
    lines,
  };
}
