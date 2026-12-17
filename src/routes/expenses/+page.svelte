<script lang="ts">
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import Pager from "#lib/components/Pager.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate } from "#lib/format.ts";
  import { EXPENSE_STATUS_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const LIMIT = 25;
  let status = $state(page.url.searchParams.get("status") ?? "");
  let paymentStatus = $state("");
  let search = $state("");
  let offset = $state(0);

  const res = new Resource(() =>
    api.expenses.list(ctx.cid, { status, paymentStatus, q: search, limit: LIMIT, offset }),
  );
  $effect(() => {
    // load() evaluates the request arguments synchronously, so the filters below are tracked by this effect.
    if (ctx.cid) void res.load({ keepData: true });
  });
  const filtered = $derived(status !== "" || paymentStatus !== "" || search !== "");
</script>

<PageHeader title="Expenses" subtitle="Submit, approve and post expenses. Posting creates a balanced journal entry.">
  {#snippet actions()}
    {#if ctx.can("expenses.write")}<a class="btn-primary" href="/expenses/new">New expense</a>{/if}
  {/snippet}
</PageHeader>
<RequireCompany>
  <div class="mb-4 flex flex-wrap items-end gap-3" role="search">
    <label class="text-sm"><span class="label">Status</span>
      <select class="input w-40" bind:value={status} onchange={() => (offset = 0)} aria-label="Status filter">
        <option value="">All</option>
        {#each Object.entries(EXPENSE_STATUS_LABEL) as [v, l] (v)}<option value={v}>{l}</option>{/each}
      </select></label>
    <label class="text-sm"><span class="label">Payment</span>
      <select class="input w-36" bind:value={paymentStatus} onchange={() => (offset = 0)} aria-label="Payment filter">
        <option value="">All</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option>
      </select></label>
    <label class="text-sm"><span class="label">Search</span>
      <input class="input w-56" type="search" placeholder="Description or number" bind:value={search} oninput={() => (offset = 0)} /></label>
  </div>

  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !res.data}
    <Loading rows={5} />
  {:else if res.data.items.length === 0}
    <EmptyState title={filtered ? "No expenses match these filters" : "No expenses yet"} text={filtered ? "Clear a filter to see more." : "Create the first expense to start the approval workflow."}>
      {#if !filtered && ctx.can("expenses.write")}<a class="btn-primary" href="/expenses/new">New expense</a>{/if}
    </EmptyState>
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full min-w-[44rem]" data-testid="expenses-table">
        <thead><tr><th class="th">Number</th><th class="th">Date</th><th class="th">Description</th><th class="th">Vendor</th><th class="th text-right">Amount</th><th class="th">Status</th><th class="th">Payment</th></tr></thead>
        <tbody>
          {#each res.data.items as e (e.id)}
            <tr class="hover:bg-slate-50">
              <td class="td"><a class="font-medium text-brand-700 hover:underline" href="/expenses/{e.id}">{e.number}</a></td>
              <td class="td whitespace-nowrap">{formatDate(e.expenseDate)}</td>
              <td class="td">{e.description}</td>
              <td class="td text-slate-600">{e.vendorName ?? ""}</td>
              <td class="td text-right"><Money value={e.amount} /></td>
              <td class="td"><StatusChip status={e.status} /></td>
              <td class="td">{#if e.status === "posted" || e.status === "reversed"}<StatusChip status={e.paymentStatus} />{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <Pager {offset} limit={LIMIT} count={res.data.items.length} total={res.data.total} onchange={(o) => (offset = o)} />
  {/if}
</RequireCompany>
