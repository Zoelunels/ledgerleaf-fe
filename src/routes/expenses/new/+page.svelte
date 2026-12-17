<script lang="ts">
  import { goto } from "$app/navigation";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import ExpenseForm from "#lib/components/ExpenseForm.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { loadExpenseLookups } from "#lib/lookups.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const lookups = new Resource(() => loadExpenseLookups(ctx.cid));
  $effect(() => {
    if (ctx.cid) void lookups.load();
  });
</script>

<PageHeader title="New expense" subtitle="Saved as a draft. Nothing reaches the ledger until it is approved and posted." />
<RequireCompany>
  {#if !ctx.can("expenses.write")}
    <ErrorBanner error={new Error("Your role cannot create expenses.")} />
  {:else if lookups.error}
    <ErrorBanner error={lookups.error} retry={() => lookups.load()} />
  {:else if !lookups.data}
    <Loading rows={4} />
  {:else}
    <div class="card max-w-3xl">
      <ExpenseForm {...lookups.data} onsaved={(e) => goto(`/expenses/${e.id}`)} oncancel={() => goto("/expenses")} />
    </div>
  {/if}
</RequireCompany>
