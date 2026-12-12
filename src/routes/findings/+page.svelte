<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getContext } from "svelte";
  import Inspector from "#lib/components/Inspector.svelte";
  import { filterFindings, SEVERITIES, TRIAGE_STATUSES, VERDICTS } from "#lib/findings";
  import { formatConfidence } from "#lib/format";
  import type { SweepStore } from "#lib/sweep-store.svelte";

  const store = getContext<SweepStore>("sweep");

  const verdict = $derived(page.url.searchParams.get("verdict") ?? "confirmed");
  const severity = $derived(page.url.searchParams.get("severity") ?? "all");
  const category = $derived(page.url.searchParams.get("category") ?? "all");
  const repo = $derived(page.url.searchParams.get("repo") ?? "all");
  const triage = $derived(page.url.searchParams.get("triage") ?? "all");
  const minConfidence = $derived(Number(page.url.searchParams.get("min") ?? "0") || 0);
  let q = $state(page.url.searchParams.get("q") ?? "");

  const filtered = $derived(
    filterFindings(store.snapshot.findings, {
      verdict: verdict as "confirmed",
      severity: severity as "all",
      category,
      repo,
      triage: triage as "all",
      minConfidence,
      q,
    }),
  );
  const selected = $derived(store.snapshot.findings.find((finding) => finding.id === page.url.searchParams.get("id")) ?? null);

  function editUrl(): URL {
    return new URL(page.url.href);
  }

  function write(next: Record<string, string | null>) {
    const url = editUrl();
    for (const [key, value] of Object.entries(next)) {
      if (value == null || value === "") url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    if ((url.searchParams.get("verdict") ?? "confirmed") === "confirmed") url.searchParams.delete("verdict");
    for (const key of ["severity", "category", "repo", "triage"]) {
      if (url.searchParams.get(key) === "all") url.searchParams.delete(key);
    }
    if ((url.searchParams.get("min") ?? "0") === "0") url.searchParams.delete("min");
    void goto(url.pathname + url.search, { replaceState: true });
  }

  function openFinding(id: string) {
    const url = editUrl();
    url.searchParams.set("id", id);
    void goto(url.pathname + url.search);
  }

  function closeFinding() {
    const url = editUrl();
    url.searchParams.delete("id");
    void goto(url.pathname + url.search);
  }
</script>

<svelte:head><title>{selected ? selected.title : "Findings"} · BugSweeper</title></svelte:head>

<section data-testid="findings">
  {#if selected}
    <Inspector finding={selected} onclose={closeFinding} ontriage={() => store.refresh()} />
  {:else}
    <div class="page-head">
      <div>
        <h2>Findings</h2>
        <p class="lede">Confirmed first, then High → Medium → Low, then confidence. Metrics on the overview follow each repo's summary.json; this list is every finding stored under files/.</p>
      </div>
    </div>

    <div class="filters">
      <label class="field">
        <span>Verdict</span>
        <select aria-label="Verdict" value={verdict} onchange={(event) => write({ verdict: event.currentTarget.value === "confirmed" ? null : event.currentTarget.value })}>
          {#each VERDICTS as item (item)}<option value={item}>{item}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Severity</span>
        <select aria-label="Severity" value={severity} onchange={(event) => write({ severity: event.currentTarget.value })}>
          <option value="all">all</option>
          {#each SEVERITIES as item (item)}<option value={item}>{item}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Category</span>
        <select aria-label="Category" value={category} onchange={(event) => write({ category: event.currentTarget.value })}>
          <option value="all">all</option>
          {#each store.snapshot.categories as item (item)}<option value={item}>{item}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Repo</span>
        <select aria-label="Repository" value={repo} onchange={(event) => write({ repo: event.currentTarget.value })}>
          <option value="all">all</option>
          {#each store.snapshot.repos as item (item.name)}<option value={item.name}>{item.name}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Triage</span>
        <select aria-label="Triage" value={triage} onchange={(event) => write({ triage: event.currentTarget.value })}>
          <option value="all">all</option>
          {#each TRIAGE_STATUSES as item (item)}<option value={item}>{item}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Min confidence {minConfidence.toFixed(2)}</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={minConfidence}
          aria-label="Minimum confidence"
          oninput={(event) => write({ min: event.currentTarget.value === "0" ? null : event.currentTarget.value })}
        />
      </label>
      <label class="field search">
        <span>Search</span>
        <input
          type="search"
          value={q}
          placeholder="Title, mechanism, trigger, file"
          aria-label="Search findings"
          oninput={(event) => {
            q = event.currentTarget.value;
            write({ q: q.trim() ? q : null });
          }}
        />
      </label>
    </div>

    <p class="match-count">{filtered.length} shown · {store.snapshot.findings.length} stored</p>
    <div class="finding-list">
      {#if filtered.length === 0}
        <div class="empty">No findings match these filters.</div>
      {/if}
      {#each filtered as finding (finding.id)}
        <button type="button" class="finding" data-testid="finding-row" onclick={() => openFinding(finding.id)}>
          <span class="pill sev-{finding.severity}">{finding.severity}</span>
          <span class="pill verdict-{finding.verdict}">{finding.verdict}</span>
          <span class="conf">{formatConfidence(finding.confidence)}</span>
          <span class="finding-main">
            <span class="title">{finding.title}</span>
            <span class="loc">{finding.repo} · {finding.file}:{finding.lines || "?"}</span>
          </span>
          <span class="triage-label">{finding.triage.status}</span>
        </button>
      {/each}
    </div>
  {/if}
</section>
