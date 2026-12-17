<script lang="ts">
  import type { Snippet } from "svelte";
  import CreateCompany from "#lib/components/CreateCompany.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import { ctx } from "#lib/context.svelte.ts";

  let { children }: { children: Snippet } = $props();
</script>

{#if ctx.company}
  {@render children()}
{:else if ctx.loaded}
  <div class="card mx-auto max-w-lg">
    <h1 class="text-xl font-semibold">Set up your first company</h1>
    <p class="mt-1 mb-4 text-sm text-slate-600">A company holds its own chart of accounts, journals, expenses and bank data. You will be its owner.</p>
    <CreateCompany />
  </div>
{:else}
  <Loading rows={4} label="Loading your companies" />
{/if}
