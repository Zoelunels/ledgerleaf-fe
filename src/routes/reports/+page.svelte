<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { download, toCsv } from "#lib/csv.ts";
  import { formatDate, monthStart, today, yearStart } from "#lib/format.ts";
  import { ACCOUNT_TYPE_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  type Tab = "trial-balance" | "profit-and-loss" | "balance-sheet";
  const TABS: [Tab, string][] = [
    ["trial-balance", "Trial balance"],
    ["profit-and-loss", "Profit and loss"],
    ["balance-sheet", "Balance sheet"],
  ];
  let tab = $state<Tab>("trial-balance");
  let to = $state(today());
  let from = $state(yearStart(today()));
  let movement = $state(false);

  const tb = new Resource(() => api.reports.trialBalance(ctx.cid, { to, from: movement ? from : undefined }));
  const pl = new Resource(() => api.reports.profitAndLoss(ctx.cid, { from, to }));
  const bs = new Resource(() => api.reports.balanceSheet(ctx.cid, to));
  $effect(() => {
    if (!ctx.cid) return;
    if (tab === "trial-balance") void tb.load({ keepData: true });
    if (tab === "profit-and-loss") void pl.load({ keepData: true });
    if (tab === "balance-sheet") void bs.load({ keepData: true });
  });
  const current = $derived(tab === "trial-balance" ? tb : tab === "profit-and-loss" ? pl : bs);

  function exportCsv() {
    const co = ctx.company?.name ?? "";
    if (tab === "trial-balance" && tb.data) {
      const d = tb.data;
      download(`trial-balance-${d.to}.csv`, toCsv([[co, "Trial balance", d.basis === "movement" ? `${d.from} to ${d.to}` : `as of ${d.to}`], ["Code", "Account", "Type", "Debit", "Credit"], ...d.rows.map((r) => [r.code, r.name, r.type, r.debit, r.credit]), ["", "Total", "", d.totalDebit, d.totalCredit]]));
    } else if (tab === "profit-and-loss" && pl.data) {
      const d = pl.data;
      const sec = (title: string, lines: typeof d.revenue, total: string): string[][] => [[title, "", ""], ...lines.map((l) => [l.code, l.name, l.amount]), ["", `Total ${title.toLowerCase()}`, total]];
      download(`profit-and-loss-${d.from}-${d.to}.csv`, toCsv([[co, "Profit and loss", `${d.from} to ${d.to}`], ["Code", "Account", "Amount"], ...sec("Revenue", d.revenue, d.totalRevenue), ...sec("Cost of goods sold", d.costOfGoodsSold, d.totalCostOfGoodsSold), ["", "Gross profit", d.grossProfit], ...sec("Operating expenses", d.operatingExpenses, d.totalOperatingExpenses), ["", "Operating income", d.operatingIncome], ...sec("Other income", d.otherIncome, d.totalOtherIncome), ...sec("Other expenses", d.otherExpenses, d.totalOtherExpenses), ["", "Net income", d.netIncome]]));
    } else if (tab === "balance-sheet" && bs.data) {
      const d = bs.data;
      const sec = (title: string, lines: typeof d.assets, total: string): string[][] => [[title, "", ""], ...lines.map((l) => [l.code, l.name, l.amount]), ["", `Total ${title.toLowerCase()}`, total]];
      download(`balance-sheet-${d.asOf}.csv`, toCsv([[co, "Balance sheet", `as of ${d.asOf}`], ["Code", "Account", "Amount"], ...sec("Assets", d.assets, d.totalAssets), ...sec("Liabilities", d.liabilities, d.totalLiabilities), ["Equity", "", ""], ...d.equity.map((l) => [l.code, l.name, l.amount]), ["", "Net income to date", d.netIncomeToDate], ["", "Total equity", d.totalEquity], ["", "Total liabilities and equity", d.totalLiabilitiesAndEquity]]));
    }
  }
  function preset(kind: "month" | "year") {
    to = today();
    from = kind === "month" ? monthStart(to) : yearStart(to);
  }
</script>

{#snippet lines(title: string, rows: { accountId: string; code: string; name: string; amount: string }[], total: string, totalLabel: string)}
  <tbody>
    <tr><th class="th bg-slate-50" colspan="3" scope="colgroup">{title}</th></tr>
    {#each rows as r (r.accountId)}<tr><td class="td font-mono text-xs">{r.code}</td><td class="td">{r.name}</td><td class="td text-right"><Money value={r.amount} /></td></tr>{/each}
    {#if rows.length === 0}<tr><td class="td text-slate-400" colspan="3">None in this period</td></tr>{/if}
    <tr class="font-medium"><td class="td" colspan="2">{totalLabel}</td><td class="td text-right"><Money value={total} /></td></tr>
  </tbody>
{/snippet}

<PageHeader title="Reports" subtitle="Computed by the server from posted journal entries only, by posting date. Drafts are never included.">
  {#snippet actions()}
    <button class="btn-secondary" onclick={exportCsv} disabled={!current.data}>Export CSV</button>
    <button class="btn-secondary" onclick={() => window.print()} disabled={!current.data}>Print</button>
  {/snippet}
</PageHeader>
<RequireCompany>
  <div class="mb-4 flex gap-1 border-b border-slate-200 print:hidden" role="tablist">
    {#each TABS as [v, l] (v)}
      <button role="tab" aria-selected={tab === v} class="px-4 py-2 text-sm font-medium {tab === v ? 'border-b-2 border-brand-700 text-brand-800' : 'text-slate-600 hover:text-slate-900'}" onclick={() => (tab = v)}>{l}</button>
    {/each}
  </div>
  <div class="mb-4 flex flex-wrap items-end gap-3 print:hidden">
    {#if tab === "profit-and-loss" || (tab === "trial-balance" && movement)}
      <label class="text-sm"><span class="label">From</span><input class="input w-40" type="date" bind:value={from} aria-label="From date" /></label>
    {/if}
    <label class="text-sm"><span class="label">{tab === "profit-and-loss" ? "To" : "As of"}</span><input class="input w-40" type="date" bind:value={to} aria-label="To date" /></label>
    {#if tab === "profit-and-loss"}
      <button class="btn-ghost" onclick={() => preset("month")}>This month</button><button class="btn-ghost" onclick={() => preset("year")}>This year</button>
    {/if}
    {#if tab === "trial-balance"}
      <label class="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" bind:checked={movement} /> Movement in a date range (instead of cumulative balances)</label>
    {/if}
  </div>

  {#if current.error}
    <ErrorBanner error={current.error} retry={() => current.load()} />
  {:else if !current.data}
    <Loading rows={6} />
  {:else if tab === "trial-balance" && tb.data}
    {@const d = tb.data}
    <div class="card overflow-x-auto p-0" data-testid="report-trial-balance">
      <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Trial balance {d.basis === "movement" ? `· ${formatDate(d.from)} to ${formatDate(d.to)}` : `· as of ${formatDate(d.to)}`}</h2>
      {#if d.rows.length === 0}
        <div class="p-4"><EmptyState title="No postings" text="There is nothing posted up to this date." /></div>
      {:else}
        <table class="w-full min-w-[34rem]">
          <thead><tr><th class="th">Code</th><th class="th">Account</th><th class="th">Type</th><th class="th text-right">Debit</th><th class="th text-right">Credit</th></tr></thead>
          <tbody>{#each d.rows as r (r.accountId)}
            <tr><td class="td font-mono text-xs">{r.code}</td><td class="td">{r.name}</td><td class="td text-slate-500">{ACCOUNT_TYPE_LABEL[r.type]}</td>
              <td class="td text-right"><Money value={r.debit} muted={r.debit === "0.0000"} /></td><td class="td text-right"><Money value={r.credit} muted={r.credit === "0.0000"} /></td></tr>
          {/each}</tbody>
          <tfoot><tr class="bg-slate-50 font-semibold"><td class="td" colspan="3">Total</td><td class="td text-right" data-testid="tb-total-debit"><Money value={d.totalDebit} /></td><td class="td text-right" data-testid="tb-total-credit"><Money value={d.totalCredit} /></td></tr></tfoot>
        </table>
        <p class="px-4 py-2 text-sm {d.balanced ? 'text-teal-800' : 'text-red-700'}" role="status" data-testid="tb-balanced">{d.balanced ? "✓ Debits equal credits." : "Debits and credits differ. This should never happen; report it."}</p>
      {/if}
    </div>
  {:else if tab === "profit-and-loss" && pl.data}
    {@const d = pl.data}
    <div class="card overflow-x-auto p-0" data-testid="report-pl">
      <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Profit and loss · {formatDate(d.from)} to {formatDate(d.to)}</h2>
      <table class="w-full min-w-[30rem]">
        {@render lines("Revenue", d.revenue, d.totalRevenue, "Total revenue")}
        {@render lines("Cost of goods sold", d.costOfGoodsSold, d.totalCostOfGoodsSold, "Total cost of goods sold")}
        <tbody><tr class="bg-slate-50 font-semibold"><td class="td" colspan="2">Gross profit</td><td class="td text-right" data-testid="pl-gross"><Money value={d.grossProfit} warnNegative /></td></tr></tbody>
        {@render lines("Operating expenses", d.operatingExpenses, d.totalOperatingExpenses, "Total operating expenses")}
        <tbody><tr class="bg-slate-50 font-semibold"><td class="td" colspan="2">Operating income</td><td class="td text-right" data-testid="pl-operating"><Money value={d.operatingIncome} warnNegative /></td></tr></tbody>
        {@render lines("Other income", d.otherIncome, d.totalOtherIncome, "Total other income")}
        {@render lines("Other expenses", d.otherExpenses, d.totalOtherExpenses, "Total other expenses")}
        <tfoot><tr class="bg-brand-50 font-semibold"><td class="td" colspan="2">Net income</td><td class="td text-right" data-testid="pl-net"><Money value={d.netIncome} warnNegative /></td></tr></tfoot>
      </table>
    </div>
  {:else if tab === "balance-sheet" && bs.data}
    {@const d = bs.data}
    <div class="card overflow-x-auto p-0" data-testid="report-bs">
      <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">Balance sheet · as of {formatDate(d.asOf)}</h2>
      <table class="w-full min-w-[30rem]">
        {@render lines("Assets", d.assets, d.totalAssets, "Total assets")}
        {@render lines("Liabilities", d.liabilities, d.totalLiabilities, "Total liabilities")}
        <tbody>
          <tr><th class="th bg-slate-50" colspan="3" scope="colgroup">Equity</th></tr>
          {#each d.equity as r (r.accountId)}<tr><td class="td font-mono text-xs">{r.code}</td><td class="td">{r.name}</td><td class="td text-right"><Money value={r.amount} /></td></tr>{/each}
          <tr><td class="td"></td><td class="td">Net income to date <span class="text-xs text-slate-500">(result of revenue and expense accounts; no year-end closing entry has been posted)</span></td><td class="td text-right"><Money value={d.netIncomeToDate} warnNegative /></td></tr>
          <tr class="font-medium"><td class="td" colspan="2">Total equity</td><td class="td text-right" data-testid="bs-equity"><Money value={d.totalEquity} /></td></tr>
        </tbody>
        <tfoot>
          <tr class="bg-slate-50 font-semibold"><td class="td" colspan="2">Total liabilities and equity</td><td class="td text-right" data-testid="bs-total-le"><Money value={d.totalLiabilitiesAndEquity} /></td></tr>
        </tfoot>
      </table>
      <p class="px-4 py-2 text-sm {d.balanced ? 'text-teal-800' : 'text-red-700'}" role="status" data-testid="bs-balanced">{d.balanced ? "✓ Assets equal liabilities plus equity." : `Out of balance by ${d.difference}. This should never happen; report it.`}</p>
    </div>
  {/if}
  <p class="mt-3 text-xs text-slate-500 print:hidden">A cash flow statement is not provided yet: it needs every cash movement classified as operating, investing or financing. See the backend REPORTING document.</p>
</RequireCompany>
