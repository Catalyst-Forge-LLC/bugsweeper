import fs from "node:fs";
import path from "node:path";
import { TRIAGE_STATUSES } from "#lib/findings";
import type { TriageStatus } from "#lib/types";

export interface TriageEntry {
  status: TriageStatus;
  note: string;
  updated_at: string;
}

export interface TriageFile {
  version: 1;
  items: Record<string, TriageEntry>;
}

const STATUSES = new Set<string>(TRIAGE_STATUSES);

export function triagePath(runsDir: string): string {
  return path.join(path.resolve(runsDir), ".bugsweeper-triage.json");
}

export function emptyTriage(): TriageFile {
  return { version: 1, items: {} };
}

export function readTriage(runsDir: string): TriageFile {
  try {
    const raw = JSON.parse(fs.readFileSync(triagePath(runsDir), "utf8")) as Partial<TriageFile> | null;
    if (!raw || typeof raw !== "object" || !raw.items || typeof raw.items !== "object") return emptyTriage();
    const items: Record<string, TriageEntry> = {};
    for (const [id, entry] of Object.entries(raw.items)) {
      if (!entry || typeof entry !== "object") continue;
      if (!STATUSES.has(entry.status)) continue;
      items[id] = {
        status: entry.status,
        note: typeof entry.note === "string" ? entry.note.slice(0, 2000) : "",
        updated_at: typeof entry.updated_at === "string" ? entry.updated_at : "",
      };
    }
    return { version: 1, items };
  } catch {
    return emptyTriage();
  }
}

export function writeTriage(runsDir: string, file: TriageFile): void {
  const dest = triagePath(runsDir);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = dest + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, items: file.items }, null, 2));
  fs.renameSync(tmp, dest);
}

export function setTriage(runsDir: string, id: string, status: string, note: string): TriageEntry {
  if (!/^[a-f0-9]{8,64}$/i.test(id)) throw new Error("invalid finding id");
  if (!STATUSES.has(status)) throw new Error("invalid triage status");
  const file = readTriage(runsDir);
  const entry: TriageEntry = {
    status: status as TriageStatus,
    note: String(note ?? "").slice(0, 2000),
    updated_at: new Date().toISOString(),
  };
  file.items[id] = entry;
  writeTriage(runsDir, file);
  return entry;
}
