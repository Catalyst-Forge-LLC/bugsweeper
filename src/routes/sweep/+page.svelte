<script lang="ts">
  import { getContext } from "svelte";
  import { DEFAULT_ENDPOINT, DEFAULT_MAX_BYTES, DEFAULT_SKIP_DIRS } from "#lib/defaults";
  import type { SweepStore } from "#lib/sweep-store.svelte";

  const store = getContext<SweepStore>("sweep");

  let mode = $state<"repo" | "workspace">("repo");
  let target = $state("");
  let endpoint = $state(DEFAULT_ENDPOINT);
  let model = $state("");
  let maxBytes = $state(DEFAULT_MAX_BYTES);
  let skipDirs = $state(DEFAULT_SKIP_DIRS.join(", "));
  let verify = $state(true);
  let doubleCheck = $state(true);
  let busy = $state(false);
  let message = $state("");
  let logSource = $state<"overnight" | "ui">("overnight");
  let logEl = $state<HTMLPreElement | null>(null);

  const lines = $derived(logSource === "ui" ? store.snapshot.log.ui : store.snapshot.log.overnight);
  const running = $derived(store.snapshot.uiSweep.running);

  $effect(() => {
    lines;
    const el = logEl;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  });

  async function start(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    message = "";
    try {
      const res = await fetch("/api/sweep", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode,
          target,
          endpoint,
          model,
          maxBytes: Number(maxBytes),
          skipDirs,
          verify,
          doubleCheck,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || "Could not start sweep");
      logSource = "ui";
      message = "Sweep started. Stop affects only this UI process.";
      await store.refresh();
    } catch (err) {
      message = err instanceof Error ? err.message : "Could not start sweep";
    } finally {
      busy = false;
    }
  }

  async function stop() {
    busy = true;
    message = "";
    try {
      const res = await fetch("/api/sweep", { method: "DELETE" });
      const body = (await res.json().catch(() => ({}))) as { stopped?: boolean };
      message = body.stopped ? "Stop sent." : "No UI sweep is running.";
      await store.refresh();
    } catch (err) {
      message = err instanceof Error ? err.message : "Could not stop sweep";
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Sweep · BugSweeper</title></svelte:head>

<section data-testid="sweep">
  <div class="page-head">
    <div>
      <h2>Sweep</h2>
      <p class="lede">Launch the bundled engine against one git repo or a workspace of repos. Output stays in the runs directory. Stop never signals an overnight sweep this UI did not start.</p>
    </div>
  </div>

  <form class="card" onsubmit={start} style="margin-bottom: 16px;">
    <div class="form-grid">
      <label class="field">
        <span>Mode</span>
        <select bind:value={mode}>
          <option value="repo">Single repo</option>
          <option value="workspace">Workspace</option>
        </select>
      </label>
      <label class="field">
        <span>{mode === "repo" ? "Repo path" : "Workspace path"}</span>
        <input bind:value={target} spellcheck="false" placeholder={mode === "repo" ? "/path/to/repo" : "/path/to/workspace"} required />
      </label>
      <label class="field">
        <span>Endpoint</span>
        <input bind:value={endpoint} spellcheck="false" placeholder={DEFAULT_ENDPOINT} required />
      </label>
      <label class="field">
        <span>Model</span>
        <input bind:value={model} spellcheck="false" placeholder="model name" required />
      </label>
      <label class="field">
        <span>Max bytes</span>
        <input type="number" min="1000" max="5000000" bind:value={maxBytes} />
      </label>
      <label class="field">
        <span>Skip folders</span>
        <input bind:value={skipDirs} spellcheck="false" />
        <p class="help">Comma-separated. A list replaces the engine default. Leave the defaults in place to keep the built-in set, including tests, dist, and node_modules.</p>
      </label>
    </div>
    <div class="checks">
      <label><input type="checkbox" bind:checked={verify} /> Verify with the skeptic</label>
      <label><input type="checkbox" bind:checked={doubleCheck} /> Second opinion on confirmations</label>
    </div>
    <div class="form-actions" style="margin-top: 12px;">
      <button class="primary" type="submit" disabled={busy || running}>Start</button>
      <button class="danger" type="button" onclick={stop} disabled={busy || !running}>Stop</button>
      {#if message}<span class="quiet">{message}</span>{/if}
      {#if store.snapshot.uiSweep.exitCode != null && !running}
        <span class="quiet">last exit {store.snapshot.uiSweep.exitCode}</span>
      {/if}
    </div>
  </form>

  <div class="tabs">
    <button type="button" class:primary={logSource === "overnight"} onclick={() => (logSource = "overnight")}>overnight.log</button>
    <button type="button" class:primary={logSource === "ui"} onclick={() => (logSource = "ui")}>UI sweep</button>
  </div>
  <pre class="log" bind:this={logEl} data-testid="log">{lines.length ? lines.join("\n") : logSource === "overnight" ? "No overnight.log in this runs directory yet." : "No UI sweep output yet."}</pre>
</section>
