<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import type { ReconSession, ReconSummary } from "#lib/api/schemas.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate, formatDateTime, percent, today } from "#lib/format.ts";
  import { isSignedMoney } from "#lib/money.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const banks = new Resource(() => api.banking.accounts(ctx.cid));
  let bankId = $state("");
  let asOf = $state(today());
  $effect(() => {
    if (ctx.cid) void banks.load({ keepData: true });
  });
  $effect(() => {
    const first = banks.data?.items[0];
    if (first && !banks.data?.items.some((b) => b.id === bankId)) bankId = first.id;
  });

  const ov = new Resource(() => api.reconciliation.overview(ctx.cid, bankId, asOf));
  const history = new Resource(() => api.reconciliation.matches(ctx.cid, bankId));
  const sessions = new Resource(() => api.reconciliation.sessions(ctx.cid, bankId));
  async function reloadAll() {
    await Promise.all([ov.load({ keepData: true }), history.load({ keepData: true }), sessions.load({ keepData: true })]);
  }
  $effect(() => {
    if (ctx.cid && bankId && asOf) void reloadAll();
  });

  let bankSel = $state("");
  let lineSel = $state("");
  const selBank = $derived(ov.data?.unmatchedBank.find((t) => t.id === bankSel) ?? null);
  const selLine = $derived(ov.data?.unmatchedBook.find((l) => l.lineId === lineSel) ?? null);
  const amountsAgree = $derived(!!selBank && !!selLine && selBank.amount === selLine.amount);

  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  async function match(bankTransactionId: string, journalLineId: string, method: "manual" | "suggested") {
    busy = true;
    error = null;
    notice = "";
    try {
      await api.reconciliation.match(ctx.cid, { bankTransactionId, journalLineId, method });
      notice = "Matched. Both records stay unchanged; the match is recorded and can be undone with a reason.";
      bankSel = lineSel = "";
      await reloadAll();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  let unmatchId = $state("");
  let unmatchOpen = $state(false);
  let unmatchReason = $state("");
  async function unmatch() {
    busy = true;
    error = null;
    try {
      await api.reconciliation.unmatch(ctx.cid, unmatchId, unmatchReason.trim());
      unmatchOpen = false;
      unmatchReason = "";
      notice = "Unmatched. The match stays in the history.";
      await reloadAll();
    } catch (err) {
      unmatchOpen = false;
      error = err;
    } finally {
      busy = false;
    }
  }

  // ---- statement sessions
  let sessionOpen = $state(false);
  let statementDate = $state(today());
  let ending = $state("");
  const endingOk = $derived(isSignedMoney(ending));
  let viewing = $state<ReconSession | null>(null);
  const viewed = new Resource(() => api.reconciliation.session(ctx.cid, viewing!.id));
  async function createSession(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const s = await api.reconciliation.createSession(ctx.cid, { bankAccountId: bankId, statementDate, statementEndingBalance: ending });
      sessionOpen = false;
      await sessions.load({ keepData: true });
      openSession(s);
    } catch (err) {
      error = err;
      sessionOpen = false;
    } finally {
      busy = false;
    }
  }
  let sessionOpenView = $state(false);
  function openSession(s: ReconSession) {
    viewing = s;
    sessionOpenView = true;
    void viewed.load();
  }
  let completeError = $state<unknown>(null);
  async function complete() {
    if (!viewing) return;
    busy = true;
    completeError = null;
    try {
      await api.reconciliation.completeSession(ctx.cid, viewing.id);
      await Promise.all([viewed.load({ keepData: true }), sessions.load({ keepData: true })]);
    } catch (err) {
      completeError = err;
    } finally {
      busy = false;
    }
  }
  const summaryRows = (s: ReconSummary): [string, string][] => [
    ["Statement ending balance (typed)", s.statementEndingBalance],
    ["Statement balance from imported rows", s.computedStatementBalance],
    ["Book balance", s.bookBalance],
    ["Unmatched bank items (net)", s.unmatchedBankNet],
    ["Unmatched book items (net)", s.unmatchedBookNet],
    ["Import gap (imported vs typed)", s.importGap],
    ["Unexplained difference", s.unexplainedDifference],
  ];
</script>

<PageHeader title="Reconciliation" subtitle="Match bank statement rows to ledger lines, one to one with exactly equal amounts. Nothing is matched automatically." />
<RequireCompany>
  {#if banks.error}
    <ErrorBanner error={banks.error} retry={() => banks.load()} />
  {:else if !banks.data}
    <Loading rows={3} />
  {:else if banks.data.items.length === 0}
    <EmptyState title="No bank accounts yet" text="Add a bank account and import a statement first."><a class="btn-primary" href="/banking">Go to Banking</a></EmptyState>
  {:else}
    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="text-sm"><span class="label">Bank account</span>
        <select class="input w-64" bind:value={bankId} aria-label="Bank account" onchange={() => (bankSel = lineSel = "")}>{#each banks.data.items as b (b.id)}<option value={b.id}>{b.name} {b.accountMask}</option>{/each}</select></label>
      <label class="text-sm"><span class="label">As of</span><input class="input w-40" type="date" bind:value={asOf} /></label>
    </div>
    {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    {#if notice}<p class="mb-3 rounded-lg bg-teal-50 p-2.5 text-sm text-teal-900" role="status" data-testid="notice">{notice}</p>{/if}

    {#if ov.error}
      <ErrorBanner error={ov.error} retry={() => ov.load()} />
    {:else if !ov.data}
      <Loading rows={4} />
    {:else}
      {@const o = ov.data}
      <section class="grid gap-4 md:grid-cols-3" aria-label="Summary">
        <div class="card"><p class="text-sm text-slate-500">Matched</p><p class="mt-1 text-2xl font-semibold" data-testid="percent-matched">{percent(o.progress.percentMatched)}</p>
          <p class="text-xs text-slate-500">{o.progress.matchedBankTransactions} of {o.progress.totalBankTransactions} bank rows</p></div>
        <div class="card"><p class="text-sm text-slate-500">Unmatched bank rows</p><p class="mt-1 text-2xl font-semibold" data-testid="unmatched-bank">{o.progress.unmatchedBankTransactions}</p><p class="text-xs text-slate-500">net <Money value={o.summary.unmatchedBankNet} /></p></div>
        <div class="card"><p class="text-sm text-slate-500">Unmatched book lines</p><p class="mt-1 text-2xl font-semibold" data-testid="unmatched-book">{o.progress.unmatchedBookLines}</p><p class="text-xs text-slate-500">net <Money value={o.summary.unmatchedBookNet} /></p></div>
      </section>

      <section class="card mt-4" aria-label="Suggested matches">
        <h2 class="text-base font-semibold">Suggested matches</h2>
        <p class="mb-2 text-xs text-slate-500">Exact amount, dates within three days. A suggestion is only a hint: you confirm each one.</p>
        {#if o.suggestions.length === 0}
          <p class="text-sm text-slate-500">No suggestions right now.</p>
        {:else}
          <ul class="divide-y divide-slate-100" data-testid="suggestions">
            {#each o.suggestions as s (s.bankTransactionId + s.journalLineId)}
              {@const b = o.unmatchedBank.find((x) => x.id === s.bankTransactionId)}
              {@const l = o.unmatchedBook.find((x) => x.lineId === s.journalLineId)}
              {#if b && l}
                <li class="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                  <div class="min-w-0 flex-1">
                    <p><span class="text-slate-500">{formatDate(b.transactionDate)}</span> {b.description} <Money value={b.amount} warnNegative /></p>
                    <p><span class="text-slate-500">{formatDate(l.postingDate)}</span> {l.journalNumber} · {l.description}</p>
                    <p class="text-xs text-slate-500">{s.reasons.join(" · ")}</p>
                  </div>
                  <span class="chip {s.confidence === 'high' ? 'bg-teal-100 text-teal-800' : 'bg-amber-100 text-amber-900'}">{s.confidence === "high" ? "High confidence" : "Check carefully"}</span>
                  {#if ctx.can("reconciliation.write")}<button class="btn-primary px-3 py-1.5" disabled={busy} onclick={() => match(b.id, l.lineId, "suggested")}>Confirm match</button>{/if}
                </li>
              {/if}
            {/each}
          </ul>
        {/if}
      </section>

      <section class="mt-4 grid gap-4 lg:grid-cols-2" aria-label="Unmatched items">
        <div class="card p-0">
          <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Bank statement (unmatched)</h2>
          {#if o.unmatchedBank.length === 0}<p class="p-4 text-sm text-slate-500">Every bank row is matched.</p>{:else}
            <ul class="max-h-96 divide-y divide-slate-100 overflow-y-auto" data-testid="unmatched-bank-list">
              {#each o.unmatchedBank as t (t.id)}
                <li><label class="flex cursor-pointer items-start gap-3 px-4 py-2 text-sm hover:bg-slate-50 {bankSel === t.id ? 'bg-brand-50' : ''}">
                  <input type="radio" name="bank-row" class="mt-1" value={t.id} bind:group={bankSel} disabled={!ctx.can("reconciliation.write")} />
                  <span class="min-w-0 flex-1"><span class="block">{t.description}</span><span class="text-xs text-slate-500">{formatDate(t.transactionDate)}{t.reference ? ` · ${t.reference}` : ""}</span></span>
                  <Money value={t.amount} warnNegative /></label></li>
              {/each}
            </ul>
          {/if}
        </div>
        <div class="card p-0">
          <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Ledger lines (unmatched)</h2>
          {#if o.unmatchedBook.length === 0}<p class="p-4 text-sm text-slate-500">Every ledger line on this bank account is matched.</p>{:else}
            <ul class="max-h-96 divide-y divide-slate-100 overflow-y-auto" data-testid="unmatched-book-list">
              {#each o.unmatchedBook as l (l.lineId)}
                <li><label class="flex cursor-pointer items-start gap-3 px-4 py-2 text-sm hover:bg-slate-50 {lineSel === l.lineId ? 'bg-brand-50' : ''}">
                  <input type="radio" name="book-line" class="mt-1" value={l.lineId} bind:group={lineSel} disabled={!ctx.can("reconciliation.write")} />
                  <span class="min-w-0 flex-1"><span class="block">{l.description}</span><span class="text-xs text-slate-500">{formatDate(l.postingDate)} · <a class="text-brand-700 hover:underline" href="/journals/{l.journalId}">{l.journalNumber}</a></span></span>
                  <Money value={l.amount} warnNegative /></label></li>
              {/each}
            </ul>
          {/if}
        </div>
      </section>
      {#if ctx.can("reconciliation.write")}
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <button class="btn-primary" disabled={busy || !amountsAgree} onclick={() => selBank && selLine && match(selBank.id, selLine.lineId, "manual")} data-testid="match-selected">Match selected pair</button>
          {#if selBank && selLine && !amountsAgree}<span class="text-sm text-red-700" role="alert">Amounts differ (<Money value={selBank.amount} /> vs <Money value={selLine.amount} />). Only exactly equal amounts can be matched.</span>{/if}
          {#if !selBank || !selLine}<span class="text-sm text-slate-500">Pick one bank row and one ledger line.</span>{/if}
        </div>
      {/if}

      <section class="card mt-4 overflow-x-auto p-0" aria-label="Match history">
        <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Match history</h2>
        {#if !history.data || history.data.items.length === 0}<p class="p-4 text-sm text-slate-500">No matches yet.</p>{:else}
          <table class="w-full min-w-[44rem]" data-testid="match-history">
            <thead><tr><th class="th">Bank row</th><th class="th">Ledger line</th><th class="th text-right">Amount</th><th class="th">Status</th><th class="th">Who and when</th><th class="th"></th></tr></thead>
            <tbody>
              {#each history.data.items as m (m.id)}
                <tr class={m.status === "unmatched" ? "text-slate-500" : ""}>
                  <td class="td">{formatDate(m.bankDate)} {m.bankDescription}</td><td class="td">{m.journalNumber} · {formatDate(m.postingDate)}</td>
                  <td class="td text-right"><Money value={m.amount} /></td><td class="td"><StatusChip status={m.status === "active" ? "matched" : "unmatched"} label={m.status === "active" ? "Matched" : "Unmatched"} /></td>
                  <td class="td text-xs">{m.matchedByName}, {formatDateTime(m.matchedAt)}{#if m.status === "unmatched"}<br />Unmatched by {m.unmatchedByName}: “{m.unmatchReason}”{/if}</td>
                  <td class="td text-right">{#if m.status === "active" && ctx.can("reconciliation.write")}<button class="btn-ghost px-2 py-1 text-xs" onclick={() => { unmatchId = m.id; unmatchOpen = true; }}>Unmatch</button>{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </section>

      <section class="card mt-4" aria-label="Statement reconciliations">
        <div class="mb-2 flex items-center justify-between"><h2 class="text-base font-semibold">Statement reconciliations</h2>
          {#if ctx.can("reconciliation.write")}<button class="btn-secondary" onclick={() => { ending = ""; statementDate = today(); sessionOpen = true; }}>Start reconciliation</button>{/if}</div>
        <p class="mb-2 text-xs text-slate-500">Record the ending balance printed on the statement. It can be completed only when the books and the statement agree except for the unmatched items listed above.</p>
        {#if !sessions.data || sessions.data.items.length === 0}<p class="text-sm text-slate-500">None yet.</p>{:else}
          <ul class="divide-y divide-slate-100 text-sm" data-testid="sessions">
            {#each sessions.data.items as s (s.id)}
              <li class="flex flex-wrap items-center justify-between gap-2 py-2"><span>{formatDate(s.statementDate)} · ending <Money value={s.statementEndingBalance} /></span>
                <span class="flex items-center gap-2"><StatusChip status={s.status} label={s.status === "completed" ? "Completed" : "Open"} /><button class="btn-ghost px-2 py-1 text-xs" onclick={() => openSession(s)}>Details</button></span></li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
  {/if}
</RequireCompany>

<Modal bind:open={unmatchOpen} title="Unmatch">
  <label class="block"><span class="label">Reason (required, kept in the history and audit log)</span><textarea class="input" rows="2" name="unmatchReason" maxlength="400" bind:value={unmatchReason}></textarea></label>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (unmatchOpen = false)}>Cancel</button>
    <button class="btn-danger" disabled={busy || unmatchReason.trim() === ""} onclick={unmatch}>Unmatch</button>
  {/snippet}
</Modal>

<Modal bind:open={sessionOpen} title="Start a statement reconciliation">
  <form id="session-form" class="space-y-3" onsubmit={createSession}>
    <label class="block"><span class="label">Statement date</span><input class="input" type="date" name="statementDate" required bind:value={statementDate} /></label>
    <label class="block"><span class="label">Ending balance on the statement ({ctx.currency})</span><input class="input num" name="ending" inputmode="decimal" required bind:value={ending} />{#if ending && !endingOk}<span class="text-xs text-red-700">Use a number with at most 4 decimals.</span>{/if}</label>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (sessionOpen = false)}>Cancel</button>
    <button class="btn-primary" form="session-form" disabled={busy || !endingOk}>Start</button>
  {/snippet}
</Modal>

<Modal bind:open={sessionOpenView} title={viewing ? `Reconciliation at ${formatDate(viewing.statementDate)}` : "Reconciliation"} wide>
  {#if viewed.error}<ErrorBanner error={viewed.error} retry={() => viewed.load()} />
  {:else if !viewed.data}<Loading rows={3} />
  {:else}
    <div class="space-y-3 text-sm">
      <StatusChip status={viewed.data.status} label={viewed.data.status === "completed" ? "Completed" : "Open"} />
      {#if viewed.data.summary}
        <table class="w-full" data-testid="session-summary"><tbody>
          {#each summaryRows(viewed.data.summary) as [label, value] (label)}<tr><td class="td">{label}</td><td class="td text-right"><Money value={value} /></td></tr>{/each}
        </tbody></table>
        <p class={viewed.data.summary.balanced ? "text-teal-800" : "text-red-700"} role="status" data-testid="session-balanced">{viewed.data.summary.balanced ? "✓ Balanced: every difference is an unmatched item listed on the page." : "Not balanced: the unexplained difference or import gap is not zero. Check for missing rows, a wrong statement balance, or a bank account opened without an opening entry."}</p>
      {/if}
      {#if completeError}<ErrorBanner error={completeError} />{/if}
    </div>
  {/if}
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (sessionOpenView = false)}>Close</button>
    {#if viewed.data?.status === "open" && ctx.can("reconciliation.write")}<button class="btn-primary" disabled={busy || !viewed.data.summary?.balanced} onclick={complete} data-testid="complete-session">Complete reconciliation</button>{/if}
  {/snippet}
</Modal>
