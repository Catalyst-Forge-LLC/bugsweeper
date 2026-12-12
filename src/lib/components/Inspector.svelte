<script lang="ts">
  import { untrack } from "svelte";
  import { bugPrompt, findingMarkdown } from "#lib/report";
  import { formatConfidence, formatElapsed } from "#lib/format";
  import type { Finding, SourcePreview, TriageStatus } from "#lib/types";
  import { TRIAGE_STATUSES } from "#lib/findings";

  let {
    finding,
    onclose,
    ontriage,
  }: {
    finding: Finding;
    onclose: () => void;
    ontriage: () => Promise<void>;
  } = $props();

  let preview = $state<SourcePreview | null>(null);
  let previewError = $state<string | null>(null);
  let status = $state<TriageStatus>(untrack(() => finding.triage.status));
  let note = $state(untrack(() => finding.triage.note));
  let seen = $state(untrack(() => finding.id));
  let saving = $state(false);
  let saveMsg = $state("");
  let copyMsg = $state("");

  $effect(() => {
    if (finding.id !== seen) {
      seen = finding.id;
      status = finding.triage.status;
      note = finding.triage.note;
      saveMsg = "";
      copyMsg = "";
    }
  });

  $effect(() => {
    const repo = finding.repo;
    const file = finding.file;
    const lines = finding.lines;
    let cancelled = false;
    preview = null;
    previewError = null;
    const url = `/api/source?repo=${encodeURIComponent(repo)}&file=${encodeURIComponent(file)}&lines=${encodeURIComponent(lines)}`;
    fetch(url)
      .then(async (res) => (await res.json()) as SourcePreview)
      .then((body) => {
        if (!cancelled) preview = body;
      })
      .catch(() => {
        if (!cancelled) previewError = "Could not load the source preview.";
      });
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onclose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      copyMsg = label;
    } catch {
      copyMsg = "Clipboard unavailable";
    }
  }

  async function saveTriage() {
    saving = true;
    saveMsg = "";
    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: finding.id, status, note }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || "Could not save triage");
      saveMsg = "Saved in the runs directory";
      await ontriage();
    } catch (err) {
      saveMsg = err instanceof Error ? err.message : "Could not save triage";
    } finally {
      saving = false;
    }
  }

  const stage2 = $derived(finding.verification);
</script>

<article class="inspector" data-testid="inspector">
  <a class="back ghost btn" href="/findings" onclick={(event) => { event.preventDefault(); onclose(); }}>← Findings</a>
  <header class="inspector-head">
    <div class="pill-row">
      <span class="pill sev-{finding.severity}">{finding.severity}</span>
      <span class="pill verdict-{finding.verdict}">{finding.verdict}</span>
      <span class="pill">{finding.category}</span>
      <span class="quiet">stage 1 {finding.stage1Severity} · conf {formatConfidence(finding.confidence)}</span>
    </div>
    <h2>{finding.title}</h2>
    <p class="loc">{finding.repo} · {finding.file}:{finding.lines || "?"}</p>
    <div class="copybar">
      <button class="primary" type="button" onclick={() => copy(bugPrompt(finding), "Bug prompt copied")}>Copy bug prompt</button>
      <button type="button" onclick={() => copy(findingMarkdown(finding), "Markdown copied")}>Copy Markdown</button>
      {#if copyMsg}<span class="saved">{copyMsg}</span>{/if}
    </div>
  </header>

  <div class="inspector-grid">
    <div class="stack">
      <section class="card">
        <h3>Stage 1 — claim and mechanism</h3>
        <p>{finding.mechanism || "No mechanism recorded."}</p>
      </section>

      <section class="card">
        <h3>Stage 2 — skeptic</h3>
        {#if !stage2}
          <p>Stage 2 has not reviewed this finding. It is still a Stage 1 claim.</p>
        {:else}
          <dl class="kv">
            <div><dt>Verdict</dt><dd>{stage2.verdict}{stage2.verified_severity ? ` · ${stage2.verified_severity}` : ""}</dd></div>
            <div><dt>Trigger</dt><dd>{stage2.trigger || "—"}</dd></div>
            <div><dt>Reason</dt><dd>{stage2.reason || "—"}</dd></div>
            <div><dt>Evidence</dt><dd class="mono">{stage2.evidence_files.length ? stage2.evidence_files.join(", ") : "—"}</dd></div>
            <div>
              <dt>Review</dt>
              <dd class="quiet">
                {stage2.tool_calls ?? 0} tool calls · {stage2.rounds ?? 0} rounds
                {#if stage2.elapsed_ms != null} · {formatElapsed(stage2.elapsed_ms)}{/if}
                {#if stage2.files_read.length} · read {stage2.files_read.join(", ")}{/if}
              </dd>
            </div>
            {#if stage2.error}<div><dt>Error</dt><dd>{stage2.error}</dd></div>{/if}
          </dl>
        {/if}
      </section>

      {#if stage2?.downgraded_from}
        <section class="card downgrade">
          <h3>Downgraded from {stage2.downgraded_from}</h3>
          <p>{stage2.downgraded_because || "A later pass disagreed with the first confirmation."}</p>
        </section>
      {/if}

      {#if stage2?.second_opinion}
        <section class="card">
          <h3>Second opinion</h3>
          <dl class="kv">
            <div><dt>Verdict</dt><dd>{stage2.second_opinion.verdict}</dd></div>
            <div><dt>Trigger</dt><dd>{stage2.second_opinion.trigger || "—"}</dd></div>
            <div><dt>Reason</dt><dd>{stage2.second_opinion.reason || "—"}</dd></div>
            {#if stage2.second_opinion.tool_calls != null}
              <div><dt>Tools</dt><dd>{stage2.second_opinion.tool_calls} tool calls</dd></div>
            {/if}
          </dl>
        </section>
      {/if}

      <section class="card">
        <h3>Triage</h3>
        <p class="help">Stored in <span class="mono">.bugsweeper-triage.json</span> inside the runs directory. Scanned repos and <span class="mono">files/*.json</span> are not modified.</p>
        <div class="form-grid" style="margin-top: 10px;">
          <label class="field">
            <span>Status</span>
            <select bind:value={status}>
              {#each TRIAGE_STATUSES as item (item)}
                <option value={item}>{item}</option>
              {/each}
            </select>
          </label>
          <label class="field grow">
            <span>Note</span>
            <textarea bind:value={note} maxlength="2000" placeholder="Optional"></textarea>
          </label>
        </div>
        <div class="form-actions">
          <button type="button" onclick={saveTriage} disabled={saving}>{saving ? "Saving…" : "Save triage"}</button>
          {#if saveMsg}<span class="saved">{saveMsg}</span>{/if}
        </div>
      </section>
    </div>

    <aside class="card">
      <h3>Source · ±15 lines</h3>
      {#if previewError}
        <div class="fallback" data-testid="source-fallback"><strong>Preview unavailable</strong><p>{previewError}</p></div>
      {:else if !preview}
        <p class="quiet">Reading source…</p>
      {:else if !preview.available}
        <div class="fallback" data-testid="source-fallback">
          <strong>Repo root is not on this machine</strong>
          <p>{preview.reason}</p>
          <p>When the recorded checkout exists locally, BugSweeper reads only that tree: symlinks are resolved, and path traversal, <span class="mono">.git/</span>, and secret-like files are refused.</p>
        </div>
      {:else}
        <p class="loc" style="margin-bottom: 8px;">{preview.file}:{preview.targetStart}{preview.targetEnd !== preview.targetStart ? `-${preview.targetEnd}` : ""}</p>
        <div class="source" data-testid="source-preview">
          {#each preview.lines ?? [] as line (line.n)}
            <div class="source-row" class:hit={line.hit}>
              <span class="ln">{line.n}</span>
              <span class="code">{line.text}</span>
            </div>
          {/each}
        </div>
      {/if}
    </aside>
  </div>
</article>
