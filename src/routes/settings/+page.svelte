<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import type { Role } from "#lib/api/schemas.ts";
  import AccountSelect from "#lib/components/AccountSelect.svelte";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import CreateCompany from "#lib/components/CreateCompany.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDateTime, formatMonth, ymOf } from "#lib/format.ts";
  import { ROLE_HELP, ROLE_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";
  import { session } from "#lib/session.svelte.ts";

  const ROLES: Role[] = ["owner", "admin", "accountant", "approver", "viewer"];
  const data = new Resource(async () => {
    const [company, accounts, members, periods, categories] = await Promise.all([
      api.companies.get(ctx.cid),
      api.accounts.list(ctx.cid),
      api.companies.members(ctx.cid),
      api.periods.list(ctx.cid),
      api.expenses.categories(ctx.cid),
    ]);
    return { company, accounts: accounts.items, members: members.items, periods: periods.items, categories: categories.items };
  });
  $effect(() => {
    if (ctx.cid) void data.load({ keepData: true });
  });

  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  async function run(fn: () => Promise<unknown>, done: string) {
    busy = true;
    error = null;
    notice = "";
    try {
      await fn();
      notice = done;
      await data.load({ keepData: true });
      return true;
    } catch (err) {
      error = err;
      return false;
    } finally {
      busy = false;
    }
  }

  // company settings
  let name = $state("");
  let payables = $state("");
  let inputTax = $state("");
  let selfApproval = $state(false);
  $effect(() => {
    const c = data.data?.company;
    if (c) [name, payables, inputTax, selfApproval] = [c.name, c.payablesAccountId ?? "", c.inputTaxAccountId ?? "", c.allowSelfApproval];
  });
  const saveCompany = (e: SubmitEvent) => {
    e.preventDefault();
    return run(
      () => api.companies.update(ctx.cid, { name, payablesAccountId: payables || null, inputTaxAccountId: inputTax || null, allowSelfApproval: selfApproval }),
      "Settings saved.",
    ).then(() => ctx.load(ctx.cid));
  };

  // members
  let memberEmail = $state("");
  let memberRole = $state<Role>("accountant");
  const addMember = (e: SubmitEvent) => {
    e.preventDefault();
    return run(() => api.companies.addMember(ctx.cid, { email: memberEmail, role: memberRole }), "Member added.").then((ok) => {
      if (ok) memberEmail = "";
    });
  };
  let removing = $state<{ userId: string; name: string } | null>(null);
  let removeOpen = $state(false);
  const removeMember = async () => {
    if (removing && (await run(() => api.companies.removeMember(ctx.cid, removing!.userId), "Member removed."))) removeOpen = false;
    else removeOpen = false;
  };

  // periods
  let periodTarget = $state("");
  let periodMode = $state<"close" | "reopen">("close");
  let periodReason = $state("");
  let periodOpen = $state(false);
  function openPeriod(ym: string, mode: "close" | "reopen") {
    [periodTarget, periodMode, periodReason, periodOpen] = [ym, mode, "", true];
  }
  async function submitPeriod() {
    const ok = await run(
      () => (periodMode === "close" ? api.periods.close(ctx.cid, periodTarget, periodReason.trim() || undefined) : api.periods.reopen(ctx.cid, periodTarget, periodReason.trim())),
      periodMode === "close" ? `${formatMonth(periodTarget)} closed. Nothing can be posted into it until the owner reopens it.` : `${formatMonth(periodTarget)} reopened.`,
    );
    periodOpen = false;
    return ok;
  }

  // categories
  let catName = $state("");
  let catAccount = $state("");
  const addCategory = (e: SubmitEvent) => {
    e.preventDefault();
    return run(() => api.expenses.createCategory(ctx.cid, { name: catName, accountId: catAccount }), "Category added.").then((ok) => {
      if (ok) [catName, catAccount] = ["", ""];
    });
  };

  let newCompanyOpen = $state(false);
</script>

<PageHeader title="Settings" subtitle="Company settings, members and roles, accounting periods and expense categories." />
<RequireCompany>
  {#if data.error}
    <ErrorBanner error={data.error} retry={() => data.load()} />
  {:else if !data.data}
    <Loading rows={5} />
  {:else}
    {@const d = data.data}
    {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    {#if notice}<p class="mb-3 rounded-lg bg-teal-50 p-2.5 text-sm text-teal-900" role="status" data-testid="notice">{notice}</p>{/if}

    <div class="grid gap-4 lg:grid-cols-2">
      <section class="card" aria-label="Company">
        <h2 class="mb-3 text-base font-semibold">Company</h2>
        <form class="space-y-3" onsubmit={saveCompany}>
          <label class="block"><span class="label">Name</span><input class="input" name="companyName" required maxlength="100" bind:value={name} disabled={!ctx.can("settings.write")} /></label>
          <p class="text-sm text-slate-600">Base currency <strong>{d.company.baseCurrency}</strong> (fixed). Postings in any other currency are rejected.</p>
          <label class="block"><span class="label">Accounts payable account</span><AccountSelect accounts={d.accounts} types={["liability"]} bind:value={payables} label="Accounts payable account" placeholder="Not set" disabled={!ctx.can("settings.write")} />
            <span class="text-xs text-slate-500">Where unpaid expenses are credited when they are posted.</span></label>
          <label class="block"><span class="label">Input tax account</span><AccountSelect accounts={d.accounts} types={["asset"]} bind:value={inputTax} label="Input tax account" placeholder="Not set (tax is expensed)" disabled={!ctx.can("settings.write")} />
            <span class="text-xs text-slate-500">If set, the tax portion you enter on an expense is debited here. LedgerLeaf does not calculate tax.</span></label>
          <label class="flex items-start gap-2 text-sm"><input type="checkbox" class="mt-1" bind:checked={selfApproval} disabled={!ctx.can("settings.write")} />
            <span>Allow people to approve expenses they created or submitted <span class="text-slate-500">(off by default: separation of duties)</span></span></label>
          {#if ctx.can("settings.write")}<button class="btn-primary" disabled={busy}>Save settings</button>{:else}<p class="text-xs text-slate-500">Only owners and admins can change settings.</p>{/if}
        </form>
        <div class="mt-4 border-t border-slate-100 pt-3"><button class="btn-secondary" onclick={() => (newCompanyOpen = true)}>Create another company</button></div>
      </section>

      <section class="card" aria-label="Members">
        <h2 class="mb-3 text-base font-semibold">Members and roles</h2>
        <table class="w-full" data-testid="members-table">
          <tbody>
            {#each d.members as m (m.userId)}
              <tr>
                <td class="td">{m.name}<br /><span class="text-xs text-slate-500">{m.email}</span></td>
                <td class="td">
                  {#if ctx.can("members.manage")}
                    <select class="input py-1" aria-label={`Role of ${m.name}`} value={m.role} disabled={busy} onchange={(e) => run(() => api.companies.setRole(ctx.cid, m.userId, e.currentTarget.value as Role), "Role updated.")}>
                      {#each ROLES as r (r)}<option value={r}>{ROLE_LABEL[r]}</option>{/each}
                    </select>
                  {:else}{ROLE_LABEL[m.role]}{/if}
                </td>
                <td class="td text-right">{#if ctx.can("members.manage") && m.userId !== session.user?.id}<button class="btn-ghost px-2 py-1 text-xs text-red-700" onclick={() => { removing = { userId: m.userId, name: m.name }; removeOpen = true; }}>Remove</button>{/if}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if ctx.can("members.manage")}
          <form class="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3" onsubmit={addMember}>
            <label class="block"><span class="label">Add by email (they must have an account)</span><input class="input w-60" type="email" name="memberEmail" required bind:value={memberEmail} /></label>
            <label class="block"><span class="label">Role</span><select class="input w-36" name="memberRole" bind:value={memberRole}>{#each ROLES as r (r)}<option value={r}>{ROLE_LABEL[r]}</option>{/each}</select></label>
            <button class="btn-primary" disabled={busy}>Add</button>
          </form>
        {/if}
        <dl class="mt-3 space-y-0.5 text-xs text-slate-500">{#each ROLES as r (r)}<div><dt class="inline font-medium text-slate-700">{ROLE_LABEL[r]}:</dt> <dd class="inline">{ROLE_HELP[r]}</dd></div>{/each}</dl>
      </section>
    </div>

    <section class="card mt-4 overflow-x-auto" aria-label="Accounting periods">
      <h2 class="mb-1 text-base font-semibold">Accounting periods</h2>
      <p class="mb-3 text-xs text-slate-500">Closing a month blocks posting into it. Only an owner can reopen one, with a reason, and both actions are audited. A month with draft journals cannot be closed.</p>
      {#if d.periods.length === 0}<p class="text-sm text-slate-500">Periods appear automatically as entries are posted.</p>{:else}
        <table class="w-full min-w-[34rem]" data-testid="periods-table">
          <thead><tr><th class="th">Month</th><th class="th">Status</th><th class="th text-right">Posted</th><th class="th text-right">Drafts</th><th class="th">Closed</th><th class="th"></th></tr></thead>
          <tbody>
            {#each d.periods as p (p.id)}
              {@const ym = ymOf(p)}
              <tr data-period={ym}>
                <td class="td font-medium">{formatMonth(ym)}</td><td class="td"><StatusChip status={p.status} label={p.status === "open" ? "Open" : "Closed"} /></td>
                <td class="td num">{p.journalCount}</td><td class="td num">{p.draftCount}</td>
                <td class="td text-xs">{#if p.closedAt}{p.closedByName}, {formatDateTime(p.closedAt)}{/if}</td>
                <td class="td text-right">
                  {#if p.status === "open" && ctx.can("periods.close")}<button class="btn-secondary px-3 py-1 text-xs" onclick={() => openPeriod(ym, "close")} disabled={busy}>Close month</button>{/if}
                  {#if p.status === "closed" && ctx.can("periods.reopen")}<button class="btn-secondary px-3 py-1 text-xs" onclick={() => openPeriod(ym, "reopen")} disabled={busy}>Reopen</button>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>

    <section class="card mt-4" aria-label="Expense categories">
      <h2 class="mb-3 text-base font-semibold">Expense categories</h2>
      <ul class="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{#each d.categories as c (c.id)}<li class="flex justify-between border-b border-slate-100 py-1"><span class={c.isActive ? "" : "text-slate-400"}>{c.name}</span><span class="font-mono text-xs text-slate-500">{c.accountCode} {c.accountName}</span></li>{/each}</ul>
      {#if ctx.can("accounts.write")}
        <form class="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3" onsubmit={addCategory}>
          <label class="block"><span class="label">New category</span><input class="input w-56" name="catName" required maxlength="100" bind:value={catName} /></label>
          <label class="block"><span class="label">Expense account</span><div class="w-64"><AccountSelect accounts={d.accounts} types={["expense"]} bind:value={catAccount} label="Expense account" required /></div></label>
          <button class="btn-primary" disabled={busy || !catAccount}>Add</button>
        </form>
      {/if}
    </section>
  {/if}
</RequireCompany>

<ConfirmDialog bind:open={removeOpen} title="Remove member?" confirmLabel="Remove" danger {busy} onconfirm={removeMember}><p>{removing?.name} will lose access to this company. Their past actions stay in the audit log.</p></ConfirmDialog>

<Modal bind:open={periodOpen} title={periodMode === "close" ? `Close ${formatMonth(periodTarget)}?` : `Reopen ${formatMonth(periodTarget)}?`}>
  <div class="space-y-3 text-sm">
    <p>{periodMode === "close" ? "Nothing can be posted or reversed into this month while it is closed." : "Posting into this month becomes possible again. This is recorded in the audit log with your reason."}</p>
    <label class="block"><span class="label">Reason {periodMode === "close" ? "(optional)" : "(required)"}</span><input class="input" name="periodReason" maxlength="500" bind:value={periodReason} /></label>
  </div>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (periodOpen = false)}>Cancel</button>
    <button class="btn-primary" disabled={busy || (periodMode === "reopen" && periodReason.trim() === "")} onclick={submitPeriod}>{periodMode === "close" ? "Close month" : "Reopen month"}</button>
  {/snippet}
</Modal>

<Modal bind:open={newCompanyOpen} title="Create another company"><CreateCompany oncreated={() => (newCompanyOpen = false)} /></Modal>
