import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { locateRepoRoot, readSourcePreview } from "../src/lib/server/source";

const dirs: string[] = [];

function makeRepo(): { root: string; outside: string } {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-src-"));
  dirs.push(parent);
  const root = path.join(parent, "repo");
  const outside = path.join(parent, "outside.txt");
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.mkdirSync(path.join(root, ".git"));
  const lines = Array.from({ length: 40 }, (_, i) => `export const line${i + 1} = ${i + 1};`);
  lines[19] = "export const bug = href;";
  fs.writeFileSync(path.join(root, "src", "app.ts"), lines.join("\n") + "\n");
  fs.writeFileSync(path.join(root, ".env"), "TOKEN=secret\n");
  fs.writeFileSync(path.join(root, ".git", "config"), "[core]\n");
  fs.writeFileSync(path.join(root, "id_rsa"), "private\n");
  fs.mkdirSync(path.join(root, "certs"));
  fs.writeFileSync(path.join(root, "certs", "server.pem"), "cert\n");
  fs.writeFileSync(outside, "outside-secret\n");
  fs.symlinkSync(outside, path.join(root, "src", "escape.ts"));
  fs.symlinkSync(path.join(root, "src", "app.ts"), path.join(root, "src", "inside.ts"));
  return { root, outside };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("source preview jail", () => {
  it("returns cited lines with context and refuses escapes, secrets, and git paths", () => {
    const { root } = makeRepo();
    const preview = readSourcePreview(root, "src/app.ts", "20-22", 2);
    expect(preview.available).toBe(true);
    expect(preview.lines?.some((line) => line.n === 20 && line.hit && line.text.includes("bug"))).toBe(true);
    expect(preview.lines?.some((line) => line.n === 18 && !line.hit)).toBe(true);
    expect(preview.lines?.some((line) => line.n === 24 && !line.hit)).toBe(true);

    const inside = readSourcePreview(root, "src/inside.ts", "20");
    expect(inside.available).toBe(true);
    expect(inside.file).toBe("src/app.ts");

    expect(readSourcePreview(root, "src/../../outside.txt", "1").available).toBe(false);
    expect(readSourcePreview(root, "../outside.txt", "1").reason).toMatch(/traversal/i);
    expect(readSourcePreview(root, "src/escape.ts", "1").reason).toMatch(/symlink/i);
    expect(readSourcePreview(root, ".env", "1").reason).toMatch(/secret|git/i);
    expect(readSourcePreview(root, "src/.env", "1").available).toBe(false);
    expect(readSourcePreview(root, ".git/config", "1").reason).toMatch(/secret|git/i);
    expect(readSourcePreview(root, "id_rsa", "1").available).toBe(false);
    expect(readSourcePreview(root, "certs/server.pem", "1").available).toBe(false);
    expect(readSourcePreview(root, "/etc/passwd", "1").reason).toMatch(/absolute/i);
    expect(readSourcePreview("/path/to/workspace/missing", "src/app.ts", "1").reason).toMatch(/not available locally/i);
    expect(locateRepoRoot("/path/to/workspace/no-such-bugsweeper-repo")).toBeNull();
  });

  it("does not follow a repo root symlink out to a secret", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "bugsweeper-root-"));
    dirs.push(parent);
    const real = path.join(parent, "real");
    const linked = path.join(parent, "linked");
    fs.mkdirSync(path.join(real, "src"), { recursive: true });
    fs.writeFileSync(path.join(real, "src", "ok.ts"), "export const n = 1;\n");
    fs.writeFileSync(path.join(parent, "secret.env"), "nope\n");
    fs.symlinkSync(real, linked);
    fs.symlinkSync(path.join(parent, "secret.env"), path.join(real, "src", "leak.ts"));
    expect(readSourcePreview(linked, "src/ok.ts", "1").available).toBe(true);
    expect(readSourcePreview(linked, "src/leak.ts", "1").available).toBe(false);
  });
});
