<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import JournalEditor from "#lib/components/JournalEditor.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate, formatDateTime, today } from "#lib/format.ts";
  import { SOURCE_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const res = new Resource(async () => {
    const [journal, accounts] = await Promise.all([api.journals.get(ctx.cid, id), api.accounts.list(ctx.cid)]);
    return { journal, accounts: accounts.items };
  });
  $effect(() => {
    if (ctx.cid && id) void res.load({ keepData: true });
  });
  const j = $derived(res.data?.journal ?? null);

  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  let deleteOpen = $state(false);
  let reverseOpen = $state(false);
  let reason = $state("");
  let reverseDate = $state(today());

  async function run(fn: () => Promise<unknown>, done: string) {
    busy = true;
    error = null;
    notice = "";
    try {
      await fn();
      notice = done;
      await res.load({ keepData: true });
      return true;
    } catch (err) {
      error = err;
      return false;
    } finally {
      busy = false;
    }
  }
  async function remove() {
    busy = true;
    error = null;
    try {
      await api.journals.remove(ctx.cid, id);
      await goto("/journals");
    } catch (err) {
      error = err;
      deleteOpen = false;
    } finally {
      busy = false;
    }
  }
  async function reverse() {
    busy = true;
    error = null;
    try {
      const r = await api.journals.reverse(ctx.cid, id, { reason: reason.trim(), postingDate: reverseDate || undefined });
      reverseOpen = false;
      reason = "";
      await goto(`/journals/${r.reversal.id}`);
    } catch (err) {
      error = err;
      reverseOpen = false;
    } finally {
      busy = false;
    }
  }
</script>

<PageHeader title={j ? (j.number ?? "Draft journal entry") : "Journal entry"} subtitle={j?.description ?? ""}>
  {#snippet actions()}<a class="btn-secondary" href="/journals">All entries</a>{/snippet}
</PageHeader>
<RequireCompany>
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !j || !res.data}
    <Loading rows={4} />
  {:else}
    {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    {#if notice}<p class="mb-3 rounded-lg bg-teal-50 p-2.5 text-sm text-teal-900" role="status" data-testid="notice">{notice}</p>{/if}

    {#if j.status === "draft" && ctx.can("journals.write")}
      <div class="card">
        <div class="mb-3 flex items-center gap-2"><StatusChip status="draft" /><span class="text-sm text-slate-500">Drafts do not affect any report until they are posted.</span></div>
        <JournalEditor accounts={res.data.accounts} journal={j} onsaved={async (_, posted) => { notice = posted ? "Posted. The entry is now permanent." : "Draft saved."; await res.load({ keepData: true }); }} />
        <div class="mt-3 border-t border-slate-100 pt-3">
          <button class="btn-ghost text-red-700" onclick={() => (deleteOpen = true)} disabled={busy}>Delete draft</button>
        </div>
      </div>
    {:else}
      <div class="card" aria-label="Journal entry">
        <div class="mb-4 flex flex-wrap items-center gap-2"><StatusChip status={j.status} />
          <span class="chip bg-slate-100 text-slate-700">{SOURCE_LABEL[j.sourceType] ?? j.sourceType}</span>
          {#if j.sourceType === "expense" && j.sourceId}<a class="text-sm text-brand-700 hover:underline" href="/expenses/{j.sourceId}">Open the expense</a>{/if}
        </div>
        <dl class="mb-4 grid gap-3 text-sm sm:grid-cols-4">
          <div><dt class="text-slate-500">Transaction date</dt><dd>{formatDate(j.transactionDate)}</dd></div>
          <div><dt class="text-slate-500">Posting date</dt><dd data-testid="posting-date">{formatDate(j.postingDate)}</dd></div>
          <div><dt class="text-slate-500">Reference</dt><dd>{j.reference || "None"}</dd></div>
          <div><dt class="text-slate-500">Posted by</dt><dd>{j.postedBy.name ?? ""} <span class="text-xs text-slate-500">{formatDateTime(j.postedAt)}</span></dd></div>
        </dl>
        <div class="overflow-x-auto rounded-lg border border-slate-200">
          <table class="w-full min-w-[34rem]" data-testid="journal-lines">
            <thead><tr><th class="th">Account</th><th class="th">Note</th><th class="th text-right">Debit</th><th class="th text-right">Credit</th></tr></thead>
            <tbody>
              {#each j.lines as l (l.id)}
                <tr><td class="td"><span class="font-mono text-xs">{l.accountCode}</span> {l.accountName}</td><td class="td text-slate-600">{l.description}</td>
                  <td class="td text-right"><Money value={l.debit} muted={l.debit === "0.0000"} /></td><td class="td text-right"><Money value={l.credit} muted={l.credit === "0.0000"} /></td></tr>
              {/each}
            </tbody>
            <tfoot><tr class="bg-slate-50 font-medium"><td class="td" colspan="2">Totals</td><td class="td text-right"><Money value={j.totalDebit} /></td><td class="td text-right"><Money value={j.totalCredit} /></td></tr></tfoot>
          </table>
        </div>

        {#if j.reversedById}
          <p class="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" data-testid="reversed-note">This entry was reversed{#if j.reversalReason}: “{j.reversalReason}”{/if}. <a class="font-medium underline" href="/journals/{j.reversedById}">View the reversing entry</a>. The lines above are unchanged.</p>
        {/if}
        {#if j.reversesId}
          <p class="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">This entry reverses <a class="font-medium text-brand-700 underline" href="/journals/{j.reversesId}">the original</a>{#if j.reversalReason}. Reason: “{j.reversalReason}”{/if}.</p>
        {/if}

        <div class="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {#if j.status === "posted" && !j.reversesId && ctx.can("journals.reverse")}
            <button class="btn-secondary" onclick={() => { reverseDate = today(); reverseOpen = true; }} disabled={busy}>Reverse this entry</button>
          {/if}
          {#if j.status === "posted" && j.reversesId}<span class="text-sm text-slate-500">A reversing entry cannot itself be reversed.</span>{/if}
        </div>
      </div>
    {/if}
  {/if}
</RequireCompany>

<ConfirmDialog bind:open={deleteOpen} title="Delete this draft?" confirmLabel="Delete draft" danger {busy} onconfirm={remove}><p>The draft and its lines will be removed. Only drafts can be deleted.</p></ConfirmDialog>

<Modal bind:open={reverseOpen} title="Reverse journal entry">
  <div class="space-y-3 text-sm">
    <p>This posts a new entry with debits and credits swapped and marks <strong>{j?.number}</strong> as reversed. The original is never changed, and it cannot be reversed twice.</p>
    <label class="block"><span class="label">Reason (required, kept in the audit log)</span><textarea class="input" rows="2" maxlength="400" name="reason" bind:value={reason}></textarea></label>
    <label class="block"><span class="label">Posting date of the reversal</span><input class="input" type="date" name="reverseDate" bind:value={reverseDate} />
      <span class="text-xs text-slate-500">Must be in an open period and not before {j ? formatDate(j.postingDate) : "the original"}.</span></label>
  </div>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (reverseOpen = false)}>Cancel</button>
    <button class="btn-danger" onclick={reverse} disabled={busy || reason.trim() === ""}>{busy ? "Reversing…" : "Post reversal"}</button>
  {/snippet}
</Modal>
