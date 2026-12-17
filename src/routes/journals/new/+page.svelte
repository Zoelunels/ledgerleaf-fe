<script lang="ts">
  import { goto } from "$app/navigation";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import JournalEditor from "#lib/components/JournalEditor.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const accounts = new Resource(() => api.accounts.list(ctx.cid));
  $effect(() => {
    if (ctx.cid) void accounts.load();
  });
</script>

<PageHeader title="New journal entry" subtitle="Debits must equal credits. A draft can be saved unbalanced; only a balanced entry can be posted." />
<RequireCompany>
  {#if !ctx.can("journals.write")}
    <ErrorBanner error={new Error("Your role cannot create journal entries.")} />
  {:else if accounts.error}
    <ErrorBanner error={accounts.error} retry={() => accounts.load()} />
  {:else if !accounts.data}
    <Loading rows={4} />
  {:else}
    <div class="card"><JournalEditor accounts={accounts.data.items} onsaved={(j) => goto(`/journals/${j.id}`)} oncancel={() => goto("/journals")} /></div>
  {/if}
</RequireCompany>
