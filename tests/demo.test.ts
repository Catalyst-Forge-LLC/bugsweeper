import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { filterFindings } from "../src/lib/findings";
import { loadRuns } from "../src/lib/server/runs";
import { locateRepoRoot, readSourcePreview } from "../src/lib/server/source";

describe("demo fixture", () => {
  it("matches summary counts and can preview the local widgetkit checkout", () => {
    const loaded = loadRuns(path.resolve("fixtures/demo-runs"), { fresh: true });
    expect(loaded.repos.map((repo) => repo.name).sort()).toEqual(["northstar", "ollanet", "widgetkit"]);
    expect(loaded.statusText).toMatch(/idle/);
    expect(loaded.metrics.reposScanned).toBe(2);
    expect(loaded.metrics.reposQueued).toBe(1);

    for (const repo of loaded.repos) {
      const confirmed = loaded.findings.filter((finding) => finding.repo === repo.name && finding.verdict === "confirmed");
      const counts = { high: 0, medium: 0, low: 0 };
      for (const finding of confirmed) counts[finding.severity]++;
      expect(repo.confirmed).toEqual(counts);
    }

    const high = loaded.findings.find((finding) => finding.repo === "widgetkit" && finding.severity === "high");
    expect(high?.verification?.second_opinion?.verdict).toBe("confirmed");
    const preview = readSourcePreview(high?.repoRoot, high?.file ?? "", high?.lines ?? "");
    expect(preview.available).toBe(true);
    expect(preview.lines?.some((line) => line.hit && line.text.includes("href"))).toBe(true);

    const ollanetRoot = loaded.repos.find((repo) => repo.name === "ollanet")?.repoRoot;
    const fallback = readSourcePreview(ollanetRoot, "src/bench.ts", "669");
    const localRoot = locateRepoRoot(ollanetRoot);
    const fileOnDisk = Boolean(localRoot && fs.existsSync(path.join(localRoot, "src", "bench.ts")));
    expect(fallback.available).toBe(fileOnDisk);

    const listed = filterFindings(loaded.findings);
    expect(listed.every((finding) => finding.verdict === "confirmed")).toBe(true);
    expect(listed[0]?.severity).toBe("high");
  });
});
