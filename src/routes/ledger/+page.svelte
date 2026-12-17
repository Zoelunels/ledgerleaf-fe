<script lang="ts">
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { download, toCsv } from "#lib/csv.ts";
  import { formatDate, today } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  let accountId = $state(page.url.searchParams.get("accountId") ?? "");
  let from = $state("");
  let to = $state(today());

  const accounts = new Resource(() => api.accounts.list(ctx.cid));
  const res = new Resource(() => api.reports.generalLedger(ctx.cid, { accountId, from, to }));
  $effect(() => {
    if (ctx.cid) {
      void accounts.load({ keepData: true });
      void res.load({ keepData: true });
    }
  });

  function exportCsv() {
    if (!res.data) return;
    const rows: string[][] = [["Account", "Posting date", "Transaction date", "Journal", "Reference", "Description", "Debit", "Credit", "Running balance"]];
    for (const s of res.data.sections) {
      const label = `${s.account.code} ${s.account.name}`;
      rows.push([label, "", "", "", "", "Opening balance", "", "", s.openingBalance]);
      for (const l of s.lines) rows.push([label, l.postingDate, l.transactionDate, l.journalNumber, l.reference, l.description, l.debit, l.credit, l.runningBalance]);
      rows.push([label, "", "", "", "", "Closing balance", s.totalDebit, s.totalCredit, s.closingBalance]);
    }
    download(`general-ledger-${to}.csv`, toCsv(rows));
  }
</script>

<PageHeader title="General Ledger" subtitle="Derived from posted journal lines by posting date. Balances use each account's natural sign (debit for assets and expenses, credit for the rest).">
  {#snippet actions()}<button class="btn-secondary" onclick={exportCsv} disabled={!res.data || res.data.sections.length === 0}>Export CSV</button>{/snippet}
</PageHeader>
<RequireCompany>
  <div class="mb-4 flex flex-wrap items-end gap-3" role="search">
    <label class="text-sm"><span class="label">Account</span>
      <select class="input w-72" bind:value={accountId} aria-label="Account">
        <option value="">All accounts with activity</option>
        {#each (accounts.data?.items ?? []).filter((a) => !a.hasChildren) as a (a.id)}<option value={a.id}>{a.code} · {a.name}</option>{/each}
      </select></label>
    <label class="text-sm"><span class="label">From <span class="font-normal text-slate-500">(blank = beginning)</span></span><input class="input w-40" type="date" bind:value={from} /></label>
    <label class="text-sm"><span class="label">To</span><input class="input w-40" type="date" bind:value={to} /></label>
  </div>
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !res.data}
    <Loading rows={5} />
  {:else if res.data.sections.length === 0}
    <EmptyState title="No postings in this range" text="Only posted entries appear. Drafts are not part of the ledger." />
  {:else}
    <div class="space-y-5">
      {#each res.data.sections as s (s.account.id)}
        <section class="card overflow-x-auto p-0" data-testid="ledger-section" data-code={s.account.code}>
          <h2 class="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">
            <span><span class="font-mono">{s.account.code}</span> {s.account.name}</span>
            <span class="font-normal text-slate-500">Opening <Money value={s.openingBalance} /></span>
          </h2>
          <table class="w-full min-w-[46rem]">
            <thead><tr><th class="th">Date</th><th class="th">Journal</th><th class="th">Description</th><th class="th text-right">Debit</th><th class="th text-right">Credit</th><th class="th text-right">Balance</th></tr></thead>
            <tbody>
              {#each s.lines as l (l.lineId)}
                <tr><td class="td whitespace-nowrap">{formatDate(l.postingDate)}</td>
                  <td class="td"><a class="text-brand-700 hover:underline" href="/journals/{l.journalId}">{l.journalNumber}</a></td>
                  <td class="td">{l.description}{#if l.reference} <span class="text-xs text-slate-500">({l.reference})</span>{/if}</td>
                  <td class="td text-right"><Money value={l.debit} muted={l.debit === "0.0000"} /></td>
                  <td class="td text-right"><Money value={l.credit} muted={l.credit === "0.0000"} /></td>
                  <td class="td text-right"><Money value={l.runningBalance} /></td></tr>
              {/each}
            </tbody>
            <tfoot><tr class="bg-slate-50 font-medium"><td class="td" colspan="3">Closing balance</td><td class="td text-right"><Money value={s.totalDebit} /></td><td class="td text-right"><Money value={s.totalCredit} /></td><td class="td text-right" data-testid="closing"><Money value={s.closingBalance} /></td></tr></tfoot>
          </table>
        </section>
      {/each}
    </div>
  {/if}
</RequireCompany>
