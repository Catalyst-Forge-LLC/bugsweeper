<script lang="ts">
  import { page } from "$app/state";
  import { setContext, untrack } from "svelte";
  import "@fontsource/ibm-plex-sans/latin-400.css";
  import "@fontsource/ibm-plex-sans/latin-500.css";
  import "@fontsource/ibm-plex-sans/latin-600.css";
  import "@fontsource/ibm-plex-mono/latin-400.css";
  import "@fontsource/ibm-plex-mono/latin-500.css";
  import "../app.css";
  import { formatWhen } from "#lib/format";
  import { createSweepStore } from "#lib/sweep-store.svelte";
  import type { LayoutData } from "./$types";

  let { data, children }: { data: LayoutData; children: import("svelte").Snippet } = $props();
  const store = createSweepStore(untrack(() => data.snapshot));
  setContext("sweep", store);

  let draft = $state(untrack(() => data.snapshot.runsDir));
  let switchError = $state("");

  $effect(() => {
    try {
      if (localStorage.getItem("bugsweeper-paused") === "1") store.paused = true;
    } catch {
      /* private mode */
    }
  });

  $effect(() => {
    if (store.paused) return;
    const id = setInterval(() => {
      void store.refresh();
    }, 2500);
    return () => clearInterval(id);
  });

  const sourceLabel = $derived(
    store.snapshot.demo ? "demo" : store.snapshot.source === "override" ? "custom" : store.snapshot.source === "env" ? "env" : "runs",
  );

  function togglePause() {
    store.paused = !store.paused;
    try {
      localStorage.setItem("bugsweeper-paused", store.paused ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  async function applyRuns(event: SubmitEvent) {
    event.preventDefault();
    switchError = "";
    try {
      await store.setRunsDir(draft.trim());
      draft = store.snapshot.runsDir;
    } catch (err) {
      switchError = err instanceof Error ? err.message : "Could not switch runs directory";
    }
  }

  async function resetRuns() {
    switchError = "";
    try {
      await store.setRunsDir(null);
      draft = store.snapshot.runsDir;
    } catch (err) {
      switchError = err instanceof Error ? err.message : "Could not reset runs directory";
    }
  }

  function current(href: string): "page" | undefined {
    return page.url.pathname === href ? "page" : undefined;
  }
</script>

<div class="shell">
  <header class="appbar">
    <a class="brand" href="/" aria-label="BugSweeper overview">
      <svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="2.2" y="2.2" width="27.6" height="27.6" rx="4" fill="none" stroke="currentColor" stroke-width="1.7" />
        <path d="M8 23.2 L16 7.6 L25 19.2" fill="none" stroke="#d7a15a" stroke-width="1.7" />
        <rect x="14.35" y="14.35" width="3.3" height="3.3" fill="#d7a15a" />
      </svg>
      <span>
        <h1>BugSweeper</h1>
        <p>local two-stage skeptic</p>
      </span>
    </a>
    <nav>
      <a href="/" aria-current={current("/")}>Overview</a>
      <a href="/findings" aria-current={current("/findings")}>Findings</a>
      <a href="/sweep" aria-current={current("/sweep")}>Sweep</a>
    </nav>
    <div class="appbar-side">
      <div class="status-badge" class:active={store.snapshot.active} data-testid="status-badge">
        <span class="dot"></span>
        <strong>{store.snapshot.statusText}</strong>
      </div>
      <button type="button" class="ghost" onclick={togglePause} data-testid="pause-refresh">
        {store.paused ? "Resume" : "Pause"}
      </button>
      <span class="quiet">{store.paused ? "paused" : "live · 2.5s"}</span>
    </div>
  </header>

  <form class="subbar" onsubmit={applyRuns}>
    <span class="chip" class:demo={store.snapshot.demo}>{sourceLabel}</span>
    <div class="runs-form">
      <label class="field grow">
        <span class="sr-only">Runs directory</span>
        <input
          name="runsDir"
          bind:value={draft}
          spellcheck="false"
          autocomplete="off"
          aria-label="Runs directory"
          data-testid="runs-dir"
        />
      </label>
      <button type="submit">Use</button>
      <button type="button" class="ghost" onclick={resetRuns}>Default</button>
    </div>
    <span class="quiet">{formatWhen(store.snapshot.refreshedAt)}</span>
  </form>
  {#if switchError}<p class="banner warn">{switchError}</p>{/if}
  {#if store.error}<p class="banner warn">{store.error}</p>{/if}
  {#if store.snapshot.warning}<p class="banner warn">{store.snapshot.warning}</p>{/if}

  {@render children()}
</div>

<style>
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }
</style>
