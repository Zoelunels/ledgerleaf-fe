<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type VendorInput } from "#lib/api/index.ts";
  import type { Vendor } from "#lib/api/schemas.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  let search = $state("");
  let showInactive = $state(false);
  const res = new Resource(() => api.vendors.list(ctx.cid, { q: search, active: showInactive ? undefined : "true" }));
  $effect(() => {
    if (ctx.cid) void res.load({ keepData: true });
  });

  const blank = (): VendorInput => ({ code: "", name: "", email: "", phone: "", address: "", taxId: "", notes: "" });
  let formOpen = $state(false);
  let editing = $state<Vendor | null>(null);
  let form = $state<VendorInput>(blank());
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));

  function openCreate() {
    editing = null;
    form = blank();
    error = null;
    formOpen = true;
  }
  function openEdit(v: Vendor) {
    editing = v;
    form = { code: v.code, name: v.name, email: v.email, phone: v.phone, address: v.address, taxId: v.taxId, notes: v.notes };
    error = null;
    formOpen = true;
  }
  async function save(ev: SubmitEvent) {
    ev.preventDefault();
    busy = true;
    error = null;
    try {
      if (editing) await api.vendors.update(ctx.cid, editing.id, form);
      else await api.vendors.create(ctx.cid, form);
      formOpen = false;
      await res.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function toggle(v: Vendor) {
    try {
      await api.vendors.update(ctx.cid, v.id, { isActive: !v.isActive });
      await res.load({ keepData: true });
    } catch (err) {
      error = err;
    }
  }

  let detailOpen = $state(false);
  const detail = new Resource(() => api.vendors.get(ctx.cid, detailId));
  let detailId = $state("");
  function openDetail(v: Vendor) {
    detailId = v.id;
    detailOpen = true;
    void detail.load();
  }
</script>

<PageHeader title="Vendors" subtitle="Who you buy from. A vendor is optional on an expense.">
  {#snippet actions()}{#if ctx.can("vendors.write")}<button class="btn-primary" onclick={openCreate}>New vendor</button>{/if}{/snippet}
</PageHeader>
<RequireCompany>
  <div class="mb-4 flex flex-wrap items-end gap-3">
    <label class="text-sm"><span class="label">Search</span><input class="input w-60" type="search" placeholder="Name or code" bind:value={search} /></label>
    <label class="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" bind:checked={showInactive} /> Show inactive</label>
  </div>
  {#if error && !formOpen}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !res.data}
    <Loading rows={4} />
  {:else if res.data.items.length === 0}
    <EmptyState title={search ? "No vendors match your search" : "No vendors yet"} text="Vendors let you see what you have spent and owe per supplier.">
      {#if ctx.can("vendors.write") && !search}<button class="btn-primary" onclick={openCreate}>New vendor</button>{/if}
    </EmptyState>
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full min-w-[40rem]" data-testid="vendors-table">
        <thead><tr><th class="th">Code</th><th class="th">Name</th><th class="th">Email</th><th class="th text-right">Expenses</th><th class="th">Status</th><th class="th"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {#each res.data.items as v (v.id)}
            <tr class="hover:bg-slate-50">
              <td class="td font-mono text-xs">{v.code}</td>
              <td class="td"><button class="font-medium text-brand-700 hover:underline" onclick={() => openDetail(v)}>{v.name}</button></td>
              <td class="td text-slate-600">{v.email}</td>
              <td class="td num">{v.expenseCount}</td>
              <td class="td"><StatusChip status={v.isActive ? "active" : "inactive"} label={v.isActive ? "Active" : "Inactive"} /></td>
              <td class="td text-right whitespace-nowrap">
                {#if ctx.can("vendors.write")}
                  <button class="btn-ghost px-2 py-1 text-xs" onclick={() => openEdit(v)}>Edit</button>
                  <button class="btn-ghost px-2 py-1 text-xs" onclick={() => toggle(v)}>{v.isActive ? "Deactivate" : "Activate"}</button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireCompany>

<Modal bind:open={formOpen} title={editing ? `Edit ${editing.name}` : "New vendor"}>
  <form id="vendor-form" class="space-y-3" onsubmit={save}>
    {#if error}<ErrorBanner {error} />{/if}
    <div class="grid gap-3 sm:grid-cols-3">
      <label class="block"><span class="label">Code</span><input class="input" name="code" required maxlength="30" bind:value={form.code} />{#if fields.code}<span class="text-xs text-red-700">{fields.code}</span>{/if}</label>
      <label class="block sm:col-span-2"><span class="label">Name</span><input class="input" name="name" required maxlength="150" bind:value={form.name} /></label>
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="block"><span class="label">Email</span><input class="input" type="email" name="email" bind:value={form.email} /></label>
      <label class="block"><span class="label">Phone</span><input class="input" name="phone" bind:value={form.phone} /></label>
    </div>
    <label class="block"><span class="label">Address</span><input class="input" name="address" bind:value={form.address} /></label>
    <label class="block"><span class="label">Tax ID <span class="font-normal text-slate-500">(as printed on their invoices)</span></span><input class="input" name="taxId" bind:value={form.taxId} /></label>
    <label class="block"><span class="label">Notes</span><textarea class="input" rows="2" name="notes" bind:value={form.notes}></textarea></label>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (formOpen = false)}>Cancel</button>
    <button class="btn-primary" form="vendor-form" disabled={busy}>{busy ? "Saving…" : "Save vendor"}</button>
  {/snippet}
</Modal>

<Modal bind:open={detailOpen} title={detail.data?.name ?? "Vendor"} wide>
  {#if detail.error}<ErrorBanner error={detail.error} retry={() => detail.load()} />
  {:else if !detail.data}<Loading rows={3} />
  {:else}
    <dl class="grid gap-3 text-sm sm:grid-cols-3">
      <div><dt class="text-slate-500">Posted expenses</dt><dd class="text-lg font-semibold"><Money value={detail.data.postedTotal} /></dd></div>
      <div><dt class="text-slate-500">Still unpaid</dt><dd class="text-lg font-semibold"><Money value={detail.data.outstandingTotal} /></dd></div>
      <div><dt class="text-slate-500">Expenses</dt><dd class="text-lg font-semibold">{detail.data.expenseCount}</dd></div>
    </dl>
    <h3 class="mt-4 mb-1 text-sm font-semibold">Recent expenses</h3>
    {#if detail.data.recentExpenses.length === 0}<p class="text-sm text-slate-500">None yet.</p>{:else}
      <table class="w-full text-sm"><tbody>
        {#each detail.data.recentExpenses as x (x.id)}
          <tr><td class="td"><a class="text-brand-700 hover:underline" href="/expenses/{x.id}">{x.number}</a></td><td class="td">{formatDate(x.expenseDate)}</td><td class="td">{x.description}</td><td class="td text-right"><Money value={x.amount} /></td><td class="td"><StatusChip status={x.status} /></td></tr>
        {/each}
      </tbody></table>
    {/if}
  {/if}
</Modal>
