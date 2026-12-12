<script lang="ts">
  import { getContext } from "svelte";
  import { formatElapsed, formatPct } from "#lib/format";
  import type { RepoRow } from "#lib/types";
  import type { SweepStore } from "#lib/sweep-store.svelte";

  const store = getContext<SweepStore>("sweep");
  const metrics = $derived(store.snapshot.metrics);
  const model = $derived(store.snapshot.repos.find((repo) => repo.model)?.model ?? null);

  let q = $state("");
  type SortKey = "name" | "progress" | "eligible" | "scanned" | "high" | "medium" | "low" | "uncertain" | "rejected" | "elapsed" | "status";
  let sortKey = $state<SortKey>("high");
  let sortDir = $state<1 | -1>(-1);

  function progress(repo: RepoRow): number {
    return repo.eligible ? repo.scannedOk / repo.eligible : 0;
  }

  const rows = $derived.by(() => {
    const needle = q.trim().toLowerCase();
    const list = store.snapshot.repos.filter((repo) => {
      if (!needle) return true;
      return `${repo.name} ${repo.status} ${repo.model ?? ""}`.toLowerCase().includes(needle);
    });
    const value = (repo: RepoRow): string | number => {
      switch (sortKey) {
        case "name": return repo.name.toLowerCase();
        case "progress": return progress(repo);
        case "eligible": return repo.eligible;
        case "scanned": return repo.scannedOk;
        case "high": return repo.confirmed.high;
        case "medium": return repo.confirmed.medium;
        case "low": return repo.confirmed.low;
        case "uncertain": return repo.uncertain;
        case "rejected": return repo.rejected;
        case "elapsed": return repo.elapsedMs ?? -1;
        case "status": return repo.status.toLowerCase();
      }
    };
    return list.sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return cmp * sortDir || a.name.localeCompare(b.name);
    });
  });

  function toggle(key: SortKey) {
    if (sortKey === key) sortDir = sortDir === 1 ? -1 : 1;
    else {
      sortKey = key;
      sortDir = key === "name" || key === "status" ? 1 : -1;
    }
  }

  function ariaSort(key: SortKey): "ascending" | "descending" | "none" {
    if (sortKey !== key) return "none";
    return sortDir === 1 ? "ascending" : "descending";
  }
</script>

<svelte:head><title>Overview · BugSweeper</title></svelte:head>

<section data-testid="dashboard">
  <div class="page-head">
    <div>
      <h2>Overview</h2>
      <p class="lede">
        Stage 1 proposes concrete bugs. Stage 2 tries to disprove them with read-only tools, then a second pass re-checks every confirmation.
        {#if model}<span class="mono"> {model}</span>{/if}
      </p>
    </div>
  </div>

  <div class="metrics">
    <a class="metric" href="/findings?verdict=all">
      <span class="k">Repos scanned</span>
      <span class="v" data-testid="metric-repos">{metrics.reposScanned}</span>
      <span class="s">{metrics.reposQueued} queued · {metrics.reposTotal} total</span>
    </a>
    <a class="metric" href="/findings?verdict=all">
      <span class="k">Files</span>
      <span class="v" data-testid="metric-files">{metrics.filesScanned}</span>
      <span class="s">/ {metrics.filesEligible} eligible</span>
    </a>
    <a class="metric high" href="/findings?severity=high">
      <span class="k">High</span>
      <span class="v" data-testid="metric-high">{metrics.confirmed.high}</span>
      <span class="s">confirmed</span>
    </a>
    <a class="metric medium" href="/findings?severity=medium">
      <span class="k">Medium</span>
      <span class="v" data-testid="metric-medium">{metrics.confirmed.medium}</span>
      <span class="s">confirmed</span>
    </a>
    <a class="metric low" href="/findings?severity=low">
      <span class="k">Low</span>
      <span class="v" data-testid="metric-low">{metrics.confirmed.low}</span>
      <span class="s">confirmed</span>
    </a>
    <a class="metric" href="/findings?verdict=uncertain">
      <span class="k">Uncertain</span>
      <span class="v" data-testid="metric-uncertain">{metrics.uncertain}</span>
      <span class="s">skeptic undecided</span>
    </a>
    <a class="metric" href="/findings?verdict=rejected">
      <span class="k">Rejected</span>
      <span class="v" data-testid="metric-rejected">{metrics.rejected}</span>
      <span class="s">disproved</span>
    </a>
  </div>

  <div class="toolbar">
    <input type="search" placeholder="Filter repos" bind:value={q} aria-label="Filter repositories" />
    <span class="quiet">{rows.length} repos · counts come from summary.json</span>
  </div>

  <div class="table-wrap">
    <table class="data">
      <thead>
        <tr>
          {#each [
            ["name", "Repo"],
            ["progress", "Progress"],
            ["eligible", "Eligible"],
            ["scanned", "Scanned"],
            ["high", "Confirmed"],
            ["uncertain", "Uncertain"],
            ["rejected", "Rejected"],
            ["elapsed", "Elapsed"],
            ["status", "Status"],
          ] as [key, label] (key)}
            <th aria-sort={ariaSort(key as SortKey)}>
              <button type="button" onclick={() => toggle(key as SortKey)}>{label}</button>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#if rows.length === 0}
          <tr><td colspan="9"><div class="empty">No repositories in this runs directory.</div></td></tr>
        {/if}
        {#each rows as repo (repo.name)}
          <tr data-testid="repo-row">
            <td><a class="repo" href={`/findings?repo=${encodeURIComponent(repo.name)}`}>{repo.name}</a></td>
            <td>
              <div class="track" title={`${repo.scannedOk}/${repo.eligible}`}>
                <span style={`width: ${formatPct(repo.scannedOk, repo.eligible)}%`}></span>
              </div>
            </td>
            <td class="mono">{repo.eligible}</td>
            <td class="mono">{repo.scannedOk}{repo.pending ? ` · ${repo.pending} left` : ""}</td>
            <td>
              <span class="counts">
                <span class="sev-high">H {repo.confirmed.high}</span>
                <span class="sev-medium">M {repo.confirmed.medium}</span>
                <span class="sev-low">L {repo.confirmed.low}</span>
              </span>
            </td>
            <td class="mono">{repo.uncertain}</td>
            <td class="mono">{repo.rejected}</td>
            <td class="mono">{formatElapsed(repo.elapsedMs)}</td>
            <td class="mono" style={repo.status.toLowerCase().includes("running") ? "color: var(--brass)" : ""}>{repo.status}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
