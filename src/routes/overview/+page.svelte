<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import TrendChart from "#lib/components/TrendChart.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate, formatDateTime, formatMonth, percent } from "#lib/format.ts";
  import { actionLabel } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const res = new Resource(() => api.reports.overview(ctx.cid));
  $effect(() => {
    if (ctx.cid) void res.load();
  });
  const o = $derived(res.data);
</script>

<PageHeader title="Overview" subtitle={ctx.company ? `${ctx.company.name} · every figure is calculated by the server from posted entries` : ""} />
<RequireCompany>
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if res.loading || !o}
    <Loading rows={4} />
  {:else}
    <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key figures">
      <div class="card" data-testid="kpi-cash"><p class="text-sm text-slate-500">Cash and bank</p><p class="mt-1 text-2xl font-semibold"><Money value={o.cashAndBank.total} /></p><p class="text-xs text-slate-500">{ctx.currency}, book balance</p></div>
      <div class="card" data-testid="kpi-payables"><p class="text-sm text-slate-500">Payables outstanding</p><p class="mt-1 text-2xl font-semibold"><Money value={o.payables.outstanding} /></p><p class="text-xs text-slate-500">Posted, not yet paid</p></div>
      <div class="card" data-testid="kpi-mtd"><p class="text-sm text-slate-500">Expenses this month</p><p class="mt-1 text-2xl font-semibold"><Money value={o.expenses.monthToDate} /></p><p class="text-xs text-slate-500">{formatMonth(`${o.currentPeriod.year}-${String(o.currentPeriod.month).padStart(2, "0")}`)} · period {o.currentPeriod.status}</p></div>
      <div class="card" data-testid="kpi-ytd"><p class="text-sm text-slate-500">Expenses this year</p><p class="mt-1 text-2xl font-semibold"><Money value={o.expenses.yearToDate} /></p><p class="text-xs text-slate-500">As of {formatDate(o.asOf)}</p></div>
    </section>

    <section class="mt-4 grid gap-4 lg:grid-cols-3">
      <div class="card lg:col-span-2">
        <h2 class="mb-3 text-base font-semibold">Revenue and expenses, last six months</h2>
        {#if o.trend.every((t) => t.revenue === "0.0000" && t.expenses === "0.0000")}
          <p class="py-8 text-center text-sm text-slate-500">No posted revenue or expenses in this range yet.</p>
        {:else}
          <TrendChart points={o.trend} />
        {/if}
      </div>
      <div class="space-y-4">
        <div class="card">
          <h2 class="mb-2 text-base font-semibold">Needs attention</h2>
          <ul class="space-y-1.5 text-sm">
            <li><a class="text-brand-700 hover:underline" href="/expenses?status=submitted" data-testid="pending-approvals">{o.counts.pendingApprovals} expense{o.counts.pendingApprovals === 1 ? "" : "s"} awaiting approval</a></li>
            <li><a class="text-brand-700 hover:underline" href="/expenses?status=approved">Approved expenses waiting to be posted</a></li>
            <li><a class="text-brand-700 hover:underline" href="/journals?status=draft">{o.counts.draftJournals} draft journal{o.counts.draftJournals === 1 ? "" : "s"}</a></li>
            <li><a class="text-brand-700 hover:underline" href="/reconciliation">{o.reconciliation.unmatchedBankTransactions} unmatched bank transaction{o.reconciliation.unmatchedBankTransactions === 1 ? "" : "s"}</a></li>
          </ul>
        </div>
        <div class="card">
          <h2 class="mb-2 text-base font-semibold">Reconciliation progress</h2>
          {#if o.reconciliation.totalBankTransactions === 0}
            <p class="text-sm text-slate-500">No bank statement imported yet. <a class="text-brand-700 hover:underline" href="/banking">Import one</a>.</p>
          {:else}
            <p class="text-2xl font-semibold" data-testid="percent-matched">{percent(o.reconciliation.percentMatched)}</p>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={o.reconciliation.percentMatched} aria-valuemin="0" aria-valuemax="100" aria-label="Bank transactions matched">
              <div class="h-full rounded-full bg-brand-600" style="width: {o.reconciliation.percentMatched}%"></div>
            </div>
            <p class="mt-1 text-xs text-slate-500">{o.reconciliation.totalBankTransactions - o.reconciliation.unmatchedBankTransactions} of {o.reconciliation.totalBankTransactions} matched</p>
          {/if}
        </div>
      </div>
    </section>

    <section class="mt-4 grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h2 class="mb-2 text-base font-semibold">Bank and cash accounts</h2>
        {#if o.cashAndBank.accounts.length === 0}
          <p class="text-sm text-slate-500">No bank accounts yet. <a class="text-brand-700 hover:underline" href="/banking">Add one</a>.</p>
        {:else}
          <table class="w-full"><tbody>
            {#each o.cashAndBank.accounts as a (a.id)}
              <tr><td class="td">{a.name}</td><td class="td text-right"><Money value={a.bookBalance} /></td></tr>
            {/each}
          </tbody></table>
        {/if}
      </div>
      <div class="card">
        <h2 class="mb-2 text-base font-semibold">Recent activity</h2>
        {#if o.recentActivity.length === 0}
          <p class="text-sm text-slate-500">Nothing recorded yet.</p>
        {:else}
          <ul class="divide-y divide-slate-100 text-sm">
            {#each o.recentActivity as a (a.id)}
              <li class="flex justify-between gap-3 py-1.5"><span>{actionLabel(a.action)} <span class="text-slate-500">by {a.actorName ?? "system"}</span></span><span class="shrink-0 text-xs text-slate-500">{formatDateTime(a.createdAt)}</span></li>
            {/each}
          </ul>
        {/if}
      </div>
    </section>
  {/if}
</RequireCompany>
