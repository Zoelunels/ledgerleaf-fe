<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import { fieldErrors } from "#lib/api/client.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";

  let { oncreated }: { oncreated?: () => void } = $props();
  let name = $state("");
  let baseCurrency = $state("IDR");
  let useDefaultChart = $state(true);
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const created = (await api.companies.create({ name, baseCurrency: baseCurrency.toUpperCase(), useDefaultChart })) as { id: string };
      await ctx.load(created.id);
      oncreated?.();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<form class="space-y-4" onsubmit={submit} data-testid="create-company">
  {#if error}<ErrorBanner {error} />{/if}
  <label class="block"><span class="label">Company name</span><input class="input" name="name" required maxlength="100" bind:value={name} />{#if fields.name}<span class="text-xs text-red-700">{fields.name}</span>{/if}</label>
  <label class="block"><span class="label">Base currency</span>
    <input class="input w-28 uppercase" name="currency" required pattern="[A-Za-z]{'{3}'}" maxlength="3" bind:value={baseCurrency} />
    <span class="text-xs text-slate-500">ISO code, for example IDR or USD. A company has one currency; postings in any other currency are rejected.</span></label>
  <label class="flex items-start gap-2 text-sm"><input type="checkbox" class="mt-1" bind:checked={useDefaultChart} />
    <span>Start with a default chart of accounts and expense categories <span class="text-slate-500">(you can change everything later)</span></span></label>
  <button class="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create company"}</button>
</form>
