<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import type { Account, AccountType } from "#lib/api/schemas.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { ACCOUNT_TYPE_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const TYPES: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];
  let showInactive = $state(false);
  const res = new Resource(() => api.accounts.list(ctx.cid));
  $effect(() => {
    if (ctx.cid) void res.load({ keepData: true });
  });

  /** Accounts of one type in tree order (parents before children), with their depth. */
  function tree(items: Account[], type: AccountType): { a: Account; depth: number }[] {
    const of = items.filter((a) => a.type === type && (showInactive || a.isActive));
    const byParent = new Map<string | null, Account[]>();
    for (const a of of) {
      const k = a.parentId && of.some((p) => p.id === a.parentId) ? a.parentId : null;
      byParent.set(k, [...(byParent.get(k) ?? []), a]);
    }
    const out: { a: Account; depth: number }[] = [];
    const walk = (parent: string | null, depth: number) => {
      for (const a of (byParent.get(parent) ?? []).sort((x, y) => x.code.localeCompare(y.code))) {
        out.push({ a, depth });
        walk(a.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }

  let formOpen = $state(false);
  let editing = $state<Account | null>(null);
  let code = $state("");
  let name = $state("");
  let type = $state<AccountType>("expense");
  let reportGroup = $state("operating");
  let parentId = $state("");
  let description = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  const parents = $derived((res.data?.items ?? []).filter((a) => a.type === type && a.id !== editing?.id && !a.hasActivity));

  function openCreate() {
    editing = null;
    [code, name, type, reportGroup, parentId, description] = ["", "", "expense", "operating", "", ""];
    error = null;
    formOpen = true;
  }
  function openEdit(a: Account) {
    editing = a;
    [code, name, type, reportGroup, parentId, description] = [a.code, a.name, a.type, a.reportGroup, a.parentId ?? "", a.description];
    error = null;
    formOpen = true;
  }
  async function save(ev: SubmitEvent) {
    ev.preventDefault();
    busy = true;
    error = null;
    try {
      const common = { name, reportGroup, parentId: parentId || null, description };
      if (editing) await api.accounts.update(ctx.cid, editing.id, { ...common, ...(editing.hasActivity ? {} : { code }) });
      else await api.accounts.create(ctx.cid, { code, type, ...common });
      formOpen = false;
      await res.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function toggle(a: Account) {
    error = null;
    try {
      await api.accounts.update(ctx.cid, a.id, { isActive: !a.isActive });
      await res.load({ keepData: true });
    } catch (err) {
      error = err;
    }
  }
  let deleting = $state<Account | null>(null);
  let deleteOpen = $state(false);
  async function remove() {
    if (!deleting) return;
    busy = true;
    try {
      await api.accounts.remove(ctx.cid, deleting.id);
      deleteOpen = false;
      await res.load({ keepData: true });
    } catch (err) {
      deleteOpen = false;
      error = err;
    } finally {
      busy = false;
    }
  }
  const usesGroup = $derived(type === "expense" || type === "revenue");
</script>

<PageHeader title="Chart of Accounts" subtitle="Journals post only to active accounts that have no sub-accounts. Balances come from posted entries.">
  {#snippet actions()}{#if ctx.can("accounts.write")}<button class="btn-primary" onclick={openCreate}>New account</button>{/if}{/snippet}
</PageHeader>
<RequireCompany>
  <label class="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={showInactive} /> Show inactive accounts</label>
  {#if error && !formOpen}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !res.data}
    <Loading rows={6} />
  {:else if res.data.items.length === 0}
    <EmptyState title="The chart of accounts is empty" text="Add accounts before posting anything. Every journal line needs one.">
      {#if ctx.can("accounts.write")}<button class="btn-primary" onclick={openCreate}>New account</button>{/if}
    </EmptyState>
  {:else}
    <div class="space-y-5">
      {#each TYPES as t (t)}
        {@const rows = tree(res.data.items, t)}
        {#if rows.length}
          <section class="card overflow-x-auto p-0" aria-label={ACCOUNT_TYPE_LABEL[t]}>
            <h2 class="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">{ACCOUNT_TYPE_LABEL[t]} accounts <span class="font-normal text-slate-500">· normal balance {rows[0]!.a.normalBalance}</span></h2>
            <table class="w-full min-w-[36rem]">
              <thead><tr><th class="th w-24">Code</th><th class="th">Name</th><th class="th text-right">Balance</th><th class="th">Status</th><th class="th"><span class="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {#each rows as { a, depth } (a.id)}
                  <tr class={a.isActive ? "" : "text-slate-400"} data-code={a.code}>
                    <td class="td font-mono text-xs">{a.code}</td>
                    <td class="td" style="padding-left: {0.75 + depth * 1.25}rem">{a.name}{#if a.hasChildren} <span class="chip bg-slate-100 text-slate-600">Header</span>{/if}{#if t === "expense" && a.reportGroup !== "operating"} <span class="chip bg-slate-100 text-slate-600">{a.reportGroup === "cogs" ? "Cost of sales" : "Other"}</span>{/if}</td>
                    <td class="td text-right"><Money value={a.balance} warnNegative /></td>
                    <td class="td"><StatusChip status={a.isActive ? "active" : "inactive"} label={a.isActive ? "Active" : "Inactive"} /></td>
                    <td class="td text-right whitespace-nowrap">
                      {#if ctx.can("accounts.write")}
                        <button class="btn-ghost px-2 py-1 text-xs" onclick={() => openEdit(a)}>Edit</button>
                        <button class="btn-ghost px-2 py-1 text-xs" onclick={() => toggle(a)}>{a.isActive ? "Deactivate" : "Activate"}</button>
                        {#if !a.hasActivity && !a.hasChildren}<button class="btn-ghost px-2 py-1 text-xs text-red-700" onclick={() => { deleting = a; deleteOpen = true; }}>Delete</button>{/if}
                      {/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </section>
        {/if}
      {/each}
    </div>
  {/if}
</RequireCompany>

<Modal bind:open={formOpen} title={editing ? `Edit ${editing.code} ${editing.name}` : "New account"}>
  <form id="account-form" class="space-y-3" onsubmit={save}>
    {#if error}<ErrorBanner {error} />{/if}
    <div class="grid gap-3 sm:grid-cols-3">
      <label class="block"><span class="label">Code</span>
        <input class="input font-mono" name="code" required maxlength="20" bind:value={code} disabled={editing?.hasActivity} />{#if fields.code}<span class="text-xs text-red-700">{fields.code}</span>{/if}
        {#if editing?.hasActivity}<span class="text-xs text-slate-500">Locked: it has journal lines.</span>{/if}</label>
      <label class="block sm:col-span-2"><span class="label">Name</span><input class="input" name="name" required maxlength="100" bind:value={name} /></label>
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="block"><span class="label">Type</span>
        <select class="input" name="type" bind:value={type} disabled={!!editing}>{#each TYPES as t (t)}<option value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>{/each}</select></label>
      {#if usesGroup}
        <label class="block"><span class="label">Report group</span>
          <select class="input" name="reportGroup" bind:value={reportGroup}>
            <option value="operating">Operating</option>
            {#if type === "expense"}<option value="cogs">Cost of goods sold</option>{/if}
            <option value="other">Other (non-operating)</option>
          </select></label>
      {/if}
    </div>
    <label class="block"><span class="label">Parent account <span class="font-normal text-slate-500">(optional; makes the parent a header)</span></span>
      <select class="input" name="parent" bind:value={parentId}>
        <option value="">None (top level)</option>
        {#each parents as p (p.id)}<option value={p.id}>{p.code} · {p.name}</option>{/each}
      </select></label>
    <label class="block"><span class="label">Description</span><input class="input" name="description" maxlength="500" bind:value={description} /></label>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (formOpen = false)}>Cancel</button>
    <button class="btn-primary" form="account-form" disabled={busy}>{busy ? "Saving…" : "Save account"}</button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={deleteOpen} title="Delete account?" confirmLabel="Delete" danger {busy} onconfirm={remove}>
  <p>Delete <strong>{deleting?.code} {deleting?.name}</strong>? Only accounts with no history can be deleted. Otherwise deactivate them.</p>
</ConfirmDialog>
