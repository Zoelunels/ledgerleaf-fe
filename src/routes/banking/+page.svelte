<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import type { ImportPreview } from "#lib/api/schemas.ts";
  import AccountSelect from "#lib/components/AccountSelect.svelte";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import Pager from "#lib/components/Pager.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate, formatDateTime, today } from "#lib/format.ts";
  import { isSignedMoney } from "#lib/money.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const MAX_BYTES = 2 * 1024 * 1024;
  const banks = new Resource(async () => {
    const [b, a] = await Promise.all([api.banking.accounts(ctx.cid), api.accounts.list(ctx.cid)]);
    return { banks: b.items, accounts: a.items };
  });
  let selectedId = $state("");
  $effect(() => {
    if (ctx.cid) void banks.load({ keepData: true });
  });
  const selected = $derived(banks.data?.banks.find((b) => b.id === selectedId) ?? banks.data?.banks[0] ?? null);
  $effect(() => {
    if (selected && selected.id !== selectedId) selectedId = selected.id;
  });

  let tab = $state<"transactions" | "import" | "history">("transactions");

  // ---- transactions
  const LIMIT = 25;
  let txStatus = $state("");
  let txSearch = $state("");
  let offset = $state(0);
  const txs = new Resource(() => api.banking.transactions(ctx.cid, { bankAccountId: selectedId, status: txStatus, q: txSearch, limit: LIMIT, offset }));
  $effect(() => {
    if (ctx.cid && selectedId && tab === "transactions") void txs.load({ keepData: true });
  });
  const history = new Resource(() => api.banking.imports(ctx.cid, selectedId));
  $effect(() => {
    if (ctx.cid && selectedId && tab === "history") void history.load();
  });

  // ---- add bank account
  let addOpen = $state(false);
  let name = $state("");
  let bankName = $state("");
  let accountNumber = $state("");
  let ledgerAccountId = $state("");
  let equityAccountId = $state("");
  let opening = $state("0");
  let openingDate = $state(today());
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  const openingOk = $derived(isSignedMoney(opening));
  function openAdd() {
    [name, bankName, accountNumber, ledgerAccountId, equityAccountId, opening, openingDate] = ["", "", "", "", "", "0", today()];
    error = null;
    addOpen = true;
  }
  async function addBank(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const created = await api.banking.createAccount(ctx.cid, {
        name,
        bankName,
        accountNumber,
        currency: ctx.currency,
        openingBalance: opening,
        openingBalanceDate: openingDate,
        ledgerAccountId,
        openingEquityAccountId: equityAccountId || null,
      });
      addOpen = false;
      selectedId = created.id;
      await banks.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  // ---- import
  let file = $state<{ name: string; text: string } | null>(null);
  let dateFormat = $state<"iso" | "dmy" | "mdy">("iso");
  let fileError = $state("");
  let preview = $state<ImportPreview | null>(null);
  let importError = $state<unknown>(null);
  let importNotice = $state("");
  let importBusy = $state(false);

  async function pick(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    preview = null;
    importNotice = "";
    fileError = "";
    file = null;
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) return void (fileError = "Choose a .csv file.");
    if (f.size > MAX_BYTES) return void (fileError = "That file is larger than 2 MB. Split the statement into smaller periods.");
    file = { name: f.name, text: await f.text() };
  }
  const importBody = () => ({ bankAccountId: selectedId, fileName: file!.name, content: file!.text, dateFormat });
  async function runPreview() {
    if (!file) return;
    importBusy = true;
    importError = null;
    importNotice = "";
    try {
      preview = await api.banking.previewImport(ctx.cid, importBody());
    } catch (err) {
      importError = err;
      preview = null;
    } finally {
      importBusy = false;
    }
  }
  async function commit() {
    if (!file || !preview) return;
    importBusy = true;
    importError = null;
    try {
      const r = await api.banking.commitImport(ctx.cid, importBody());
      importNotice = `Imported ${r.importedRows} new row${r.importedRows === 1 ? "" : "s"}; ${r.duplicateRows} duplicate${r.duplicateRows === 1 ? "" : "s"} skipped; ${r.errorRows} row${r.errorRows === 1 ? "" : "s"} with errors left out. No journal entries were created.`;
      preview = null;
      file = null;
      await banks.load({ keepData: true });
    } catch (err) {
      importError = err;
    } finally {
      importBusy = false;
    }
  }
</script>

<PageHeader title="Banking" subtitle="Bank accounts and imported statements. Importing never creates journal entries; matching happens in Reconciliation.">
  {#snippet actions()}{#if ctx.can("banking.write")}<button class="btn-primary" onclick={openAdd}>Add bank account</button>{/if}{/snippet}
</PageHeader>
<RequireCompany>
  {#if banks.error}
    <ErrorBanner error={banks.error} retry={() => banks.load()} />
  {:else if !banks.data}
    <Loading rows={3} />
  {:else if banks.data.banks.length === 0}
    <EmptyState title="No bank accounts yet" text="Add the bank account first, linked to an asset account in your chart. Only the last four digits of the account number are stored.">
      {#if ctx.can("banking.write")}<button class="btn-primary" onclick={openAdd}>Add bank account</button>{/if}
    </EmptyState>
  {:else}
    <section class="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Bank accounts">
      {#each banks.data.banks as b (b.id)}
        <button class="card text-left transition hover:border-brand-500 {b.id === selectedId ? 'border-brand-600 ring-2 ring-brand-100' : ''}" onclick={() => { selectedId = b.id; offset = 0; preview = null; }} aria-pressed={b.id === selectedId} data-testid="bank-card">
          <p class="font-medium">{b.name} <span class="text-xs font-normal text-slate-500">{b.bankName}</span></p>
          <p class="text-xs text-slate-500">{b.accountMask} · ledger {b.ledgerCode}</p>
          <p class="mt-2 text-xl font-semibold"><Money value={b.bookBalance} /></p>
          <p class="text-xs text-slate-500">{b.transactionCount} imported · {b.unmatchedCount} unmatched</p>
        </button>
      {/each}
    </section>

    {#if selected}
      <div class="mb-4 flex gap-1 border-b border-slate-200" role="tablist">
        {#each [["transactions", "Transactions"], ["import", "Import statement"], ["history", "Import history"]] as const as [v, l] (v)}
          <button role="tab" aria-selected={tab === v} class="px-4 py-2 text-sm font-medium {tab === v ? 'border-b-2 border-brand-700 text-brand-800' : 'text-slate-600 hover:text-slate-900'}" onclick={() => (tab = v)}>{l}</button>
        {/each}
      </div>

      {#if tab === "transactions"}
        <div class="mb-3 flex flex-wrap items-end gap-3">
          <label class="text-sm"><span class="label">Reconciliation</span>
            <select class="input w-40" bind:value={txStatus} onchange={() => (offset = 0)} aria-label="Reconciliation filter"><option value="">All</option><option value="unmatched">Unmatched</option><option value="matched">Matched</option></select></label>
          <label class="text-sm"><span class="label">Search</span><input class="input w-52" type="search" bind:value={txSearch} oninput={() => (offset = 0)} placeholder="Description" /></label>
        </div>
        {#if txs.error}<ErrorBanner error={txs.error} retry={() => txs.load()} />
        {:else if !txs.data}<Loading rows={4} />
        {:else if txs.data.items.length === 0}
          <EmptyState title="No bank transactions" text={txStatus || txSearch ? "Nothing matches these filters." : "Import a CSV statement to see its rows here."}>
            {#if ctx.can("banking.write") && !txStatus && !txSearch}<button class="btn-primary" onclick={() => (tab = "import")}>Import a statement</button>{/if}
          </EmptyState>
        {:else}
          <div class="card overflow-x-auto p-0">
            <table class="w-full min-w-[40rem]" data-testid="bank-transactions">
              <thead><tr><th class="th">Date</th><th class="th">Description</th><th class="th">Reference</th><th class="th text-right">Money out</th><th class="th text-right">Money in</th><th class="th">Status</th></tr></thead>
              <tbody>
                {#each txs.data.items as t (t.id)}
                  <tr><td class="td whitespace-nowrap">{formatDate(t.transactionDate)}</td><td class="td">{t.description}</td><td class="td text-slate-600">{t.reference}</td>
                    <td class="td text-right"><Money value={t.debit} muted={t.debit === "0.0000"} /></td><td class="td text-right"><Money value={t.credit} muted={t.credit === "0.0000"} /></td>
                    <td class="td"><StatusChip status={t.reconciliationStatus} /></td></tr>
                {/each}
              </tbody>
            </table>
          </div>
          <Pager {offset} limit={LIMIT} count={txs.data.items.length} onchange={(o) => (offset = o)} />
        {/if}
      {:else if tab === "import"}
        {#if !ctx.can("banking.write")}
          <ErrorBanner error={new Error("Your role cannot import bank statements.")} />
        {:else}
          <div class="card max-w-3xl space-y-4" data-testid="import-panel">
            <p class="text-sm text-slate-600">Upload a CSV with a header row: <code class="rounded bg-slate-100 px-1">date</code>, <code class="rounded bg-slate-100 px-1">description</code>, optional <code class="rounded bg-slate-100 px-1">reference</code>, and either <code class="rounded bg-slate-100 px-1">debit</code> + <code class="rounded bg-slate-100 px-1">credit</code> (money out / money in) or one signed <code class="rounded bg-slate-100 px-1">amount</code>. Rows already imported are skipped. The file is read in your browser; the API stores the parsed rows and a checksum, not the file.</p>
            <div class="flex flex-wrap items-end gap-3">
              <label class="block"><span class="label">Statement file (.csv, max 2 MB)</span><input class="input" type="file" accept=".csv,text/csv" onchange={pick} data-testid="import-file" /></label>
              <label class="block"><span class="label">Date format</span>
                <select class="input w-44" bind:value={dateFormat} onchange={() => (preview = null)}><option value="iso">2026-12-31</option><option value="dmy">31/12/2026</option><option value="mdy">12/31/2026</option></select></label>
              <button class="btn-secondary" onclick={runPreview} disabled={!file || importBusy} data-testid="import-preview">{importBusy && !preview ? "Reading…" : "Preview"}</button>
            </div>
            {#if fileError}<p class="text-sm text-red-700" role="alert">{fileError}</p>{/if}
            {#if importError}<ErrorBanner error={importError} />{/if}
            {#if importNotice}<p class="rounded-lg bg-teal-50 p-2.5 text-sm text-teal-900" role="status" data-testid="import-notice">{importNotice}</p>{/if}

            {#if preview}
              <div data-testid="import-summary">
                <p class="text-sm"><strong>{preview.totalRows}</strong> rows in {preview.fileName}: <strong class="text-teal-800">{preview.newRows} new</strong>, {preview.duplicateRows} duplicate, <strong class={preview.errorRows ? "text-red-700" : ""}>{preview.errorRows} with errors</strong>.</p>
                {#if preview.errors.length}
                  <ul class="mt-2 max-h-40 list-disc space-y-0.5 overflow-y-auto rounded-lg bg-red-50 py-2 pr-3 pl-6 text-sm text-red-800" aria-label="Row errors">
                    {#each preview.errors as er (er.sourceRow)}<li>Row {er.sourceRow}: {er.message}</li>{/each}
                  </ul>
                  <p class="mt-1 text-xs text-slate-500">Rows with errors are left out. Fix the file and import again to include them.</p>
                {/if}
                {#if preview.rows.length}
                  <div class="mt-3 max-h-64 overflow-auto rounded-lg border border-slate-200">
                    <table class="w-full text-sm">
                      <thead><tr><th class="th">Row</th><th class="th">Date</th><th class="th">Description</th><th class="th text-right">Out</th><th class="th text-right">In</th><th class="th">Result</th></tr></thead>
                      <tbody>{#each preview.rows as r (r.sourceRow)}
                        <tr><td class="td">{r.sourceRow}</td><td class="td">{formatDate(r.date)}</td><td class="td">{r.description}</td><td class="td text-right"><Money value={r.debit} muted={r.debit === "0.0000"} /></td><td class="td text-right"><Money value={r.credit} muted={r.credit === "0.0000"} /></td><td class="td">{r.status}</td></tr>
                      {/each}</tbody>
                    </table>
                  </div>
                {/if}
                <div class="mt-3 flex items-center gap-3">
                  <button class="btn-primary" onclick={commit} disabled={importBusy || preview.newRows === 0} data-testid="import-commit">{importBusy ? "Importing…" : `Import ${preview.newRows} new row${preview.newRows === 1 ? "" : "s"}`}</button>
                  {#if preview.newRows === 0}<span class="text-sm text-slate-500">Nothing new to import.</span>{/if}
                </div>
              </div>
            {/if}
          </div>
        {/if}
      {:else}
        {#if history.error}<ErrorBanner error={history.error} retry={() => history.load()} />
        {:else if !history.data}<Loading rows={3} />
        {:else if history.data.items.length === 0}<EmptyState title="No imports yet" />
        {:else}
          <div class="card overflow-x-auto p-0">
            <table class="w-full min-w-[40rem]"><thead><tr><th class="th">When</th><th class="th">File</th><th class="th text-right">Rows</th><th class="th text-right">Imported</th><th class="th text-right">Duplicates</th><th class="th text-right">Errors</th><th class="th">By</th></tr></thead>
              <tbody>{#each history.data.items as h (h.id)}
                <tr><td class="td whitespace-nowrap">{formatDateTime(h.createdAt)}</td><td class="td">{h.fileName}<br /><span class="font-mono text-[10px] text-slate-400" title="SHA-256 of the file content">{h.fileSha256.slice(0, 16)}…</span></td><td class="td num">{h.totalRows}</td><td class="td num">{h.importedRows}</td><td class="td num">{h.duplicateRows}</td><td class="td num">{h.errorRows}</td><td class="td">{h.createdByName}</td></tr>
              {/each}</tbody></table>
          </div>
        {/if}
      {/if}
    {/if}
  {/if}
</RequireCompany>

<Modal bind:open={addOpen} title="Add bank account">
  <form id="bank-form" class="space-y-3" onsubmit={addBank}>
    {#if error}<ErrorBanner {error} />{/if}
    <label class="block"><span class="label">Display name</span><input class="input" name="name" required maxlength="100" bind:value={name} placeholder="Operating account" /></label>
    <label class="block"><span class="label">Bank</span><input class="input" name="bankName" required maxlength="100" bind:value={bankName} /></label>
    <label class="block"><span class="label">Account number <span class="font-normal text-slate-500">(optional)</span></span><input class="input" name="accountNumber" inputmode="numeric" autocomplete="off" bind:value={accountNumber} />
      <span class="text-xs text-slate-500">Only the last four digits are kept, and shown masked. Never enter online banking credentials anywhere in this app.</span>{#if fields.accountNumber}<span class="block text-xs text-red-700">{fields.accountNumber}</span>{/if}</label>
    <label class="block"><span class="label">Ledger account (asset)</span><AccountSelect accounts={banks.data?.accounts ?? []} types={["asset"]} bind:value={ledgerAccountId} label="Ledger account" required /></label>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="block"><span class="label">Opening balance ({ctx.currency})</span><input class="input num" name="opening" inputmode="decimal" bind:value={opening} />{#if !openingOk}<span class="text-xs text-red-700">Use a number with at most 4 decimals.</span>{/if}</label>
      <label class="block"><span class="label">As of</span><input class="input" type="date" name="openingDate" required bind:value={openingDate} /></label>
    </div>
    <label class="block"><span class="label">Opening balance offset (equity account)</span><AccountSelect accounts={banks.data?.accounts ?? []} types={["equity"]} bind:value={equityAccountId} label="Equity account" placeholder="None (no opening journal)" />
      <span class="text-xs text-slate-500">If set and the balance is not zero, a visible opening journal (Dr bank / Cr this account) is posted so the books agree with the statement.</span></label>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (addOpen = false)}>Cancel</button>
    <button class="btn-primary" form="bank-form" disabled={busy || !openingOk || !ledgerAccountId}>{busy ? "Saving…" : "Add bank account"}</button>
  {/snippet}
</Modal>
