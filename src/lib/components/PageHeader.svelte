<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, subtitle = "", actions }: { title: string; subtitle?: string; actions?: Snippet } = $props();
</script>

<svelte:head><title>{title} · LedgerLeaf</title></svelte:head>
<div class="mb-5 flex flex-wrap items-end justify-between gap-3">
  <div>
    <h1 class="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
    {#if subtitle}<p class="mt-0.5 text-sm text-slate-500">{subtitle}</p>{/if}
  </div>
  {#if actions}<div class="flex flex-wrap gap-2">{@render actions()}</div>{/if}
</div>
