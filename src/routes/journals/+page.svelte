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
  import { SOURCE_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const LIMIT = 25;
  let status = $state(page.url.searchParams.get("status") ?? "");
  let sourceType = $state("");
  let from = $state("");
  let to = $state("");
  let search = $state("");
  let offset = $state(0);
  const res = new Resource(() => api.journals.list(ctx.cid, { status, sourceType, from, to, q: search, limit: LIMIT, offset }));
  $effect(() => {
    if (ctx.cid) void res.load({ keepData: true });
  });
  const filtered = $derived(status !== "" || sourceType !== "" || from !== "" || to !== "" || search !== "");
</script>

<PageHeader title="Journal Entries" subtitle="Every change to the books is a balanced journal. Posted entries are permanent; corrections are reversals.">
  {#snippet actions()}{#if ctx.can("journals.write")}<a class="btn-primary" href="/journals/new">New journal entry</a>{/if}{/snippet}
</PageHeader>
<RequireCompany>
  <div class="mb-4 flex flex-wrap items-end gap-3" role="search">
    <label class="text-sm"><span class="label">Status</span>
      <select class="input w-36" bind:value={status} onchange={() => (offset = 0)} aria-label="Status filter">
        <option value="">All</option><option value="draft">Draft</option><option value="posted">Posted</option><option value="reversed">Reversed</option>
      </select></label>
    <label class="text-sm"><span class="label">Source</span>
      <select class="input w-44" bind:value={sourceType} onchange={() => (offset = 0)} aria-label="Source filter">
        <option value="">All</option>{#each Object.entries(SOURCE_LABEL) as [v, l] (v)}<option value={v}>{l}</option>{/each}
      </select></label>
    <label class="text-sm"><span class="label">Posted from</span><input class="input w-40" type="date" bind:value={from} onchange={() => (offset = 0)} /></label>
    <label class="text-sm"><span class="label">to</span><input class="input w-40" type="date" bind:value={to} onchange={() => (offset = 0)} /></label>
    <label class="text-sm"><span class="label">Search</span><input class="input w-48" type="search" placeholder="Description" bind:value={search} oninput={() => (offset = 0)} /></label>
  </div>
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !res.data}
    <Loading rows={5} />
  {:else if res.data.items.length === 0}
    <EmptyState title={filtered ? "No journal entries match these filters" : "No journal entries yet"} text={filtered ? "Clear a filter to see more." : "Post an expense or create a manual entry to start the ledger."}>
      {#if !filtered && ctx.can("journals.write")}<a class="btn-primary" href="/journals/new">New journal entry</a>{/if}
    </EmptyState>
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full min-w-[46rem]" data-testid="journals-table">
        <thead><tr><th class="th">Number</th><th class="th">Posting date</th><th class="th">Description</th><th class="th">Source</th><th class="th text-right">Amount</th><th class="th">Status</th></tr></thead>
        <tbody>
          {#each res.data.items as j (j.id)}
            <tr class="hover:bg-slate-50">
              <td class="td"><a class="font-medium text-brand-700 hover:underline" href="/journals/{j.id}">{j.number ?? "Draft"}</a></td>
              <td class="td whitespace-nowrap">{j.postingDate ? formatDate(j.postingDate) : `(${formatDate(j.transactionDate)})`}</td>
              <td class="td">{j.description}</td>
              <td class="td text-slate-600">{SOURCE_LABEL[j.sourceType] ?? j.sourceType}</td>
              <td class="td text-right"><Money value={j.totalDebit} /></td>
              <td class="td"><StatusChip status={j.status} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <Pager {offset} limit={LIMIT} count={res.data.items.length} onchange={(o) => (offset = o)} />
  {/if}
</RequireCompany>
