<script lang="ts">
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import ExpenseForm from "#lib/components/ExpenseForm.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import Money from "#lib/components/Money.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate, formatDateTime, today } from "#lib/format.ts";
  import { actionLabel, PAYMENT_METHODS } from "#lib/labels.ts";
  import { loadExpenseLookups } from "#lib/lookups.ts";
  import { Resource } from "#lib/resource.svelte.ts";
  import { session } from "#lib/session.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const res = new Resource(async () => {
    const [expense, lookups, company] = await Promise.all([
      api.expenses.get(ctx.cid, id),
      loadExpenseLookups(ctx.cid),
      api.companies.get(ctx.cid),
    ]);
    return { expense, lookups, company };
  });
  $effect(() => {
    if (ctx.cid && id) void res.load({ keepData: true });
  });

  const e = $derived(res.data?.expense ?? null);
  const mine = $derived(!!e && (e.createdBy === session.user?.id || e.submittedBy === session.user?.id));
  const blockedSelfApproval = $derived(mine && res.data?.company.allowSelfApproval === false);

  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  let editing = $state(false);
  let rejectOpen = $state(false);
  let rejectReason = $state("");
  let postOpen = $state(false);
  let postingDate = $state("");
  let payOpen = $state(false);
  let payBank = $state("");
  let payDate = $state(today());

  async function run(fn: () => Promise<unknown>, done = "") {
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

  const submit = () => run(() => api.expenses.submit(ctx.cid, id), "Submitted for approval.");
  const approve = () => run(() => api.expenses.approve(ctx.cid, id), "Approved.");
  async function reject() {
    if (await run(() => api.expenses.reject(ctx.cid, id, rejectReason.trim()), "Rejected. The creator can edit and resubmit.")) {
      rejectOpen = false;
      rejectReason = "";
    }
  }
  async function post() {
    if (await run(() => api.expenses.post(ctx.cid, id, postingDate || undefined), "Posted. The journal entry below was created and linked.")) postOpen = false;
  }
  async function pay() {
    if (await run(() => api.expenses.pay(ctx.cid, id, { bankAccountId: payBank, paymentDate: payDate || undefined }), "Payment posted.")) payOpen = false;
  }
  async function attach(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    await run(() => api.expenses.addAttachment(ctx.cid, id, { fileName: f.name, contentType: f.type, sizeBytes: f.size }), "Attachment recorded.");
  }
  const methodLabel = (m: string) => PAYMENT_METHODS.find(([v]) => v === m)?.[1] ?? m;
</script>

<PageHeader title={e ? `${e.number}` : "Expense"} subtitle={e?.description ?? ""}>
  {#snippet actions()}<a class="btn-secondary" href="/expenses">All expenses</a>{/snippet}
</PageHeader>
<RequireCompany>
  {#if res.error}
    <ErrorBanner error={res.error} retry={() => res.load()} />
  {:else if !e || !res.data}
    <Loading rows={4} />
  {:else}
    {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    {#if notice}<p class="mb-3 rounded-lg bg-teal-50 p-2.5 text-sm text-teal-900" role="status" data-testid="notice">{notice}</p>{/if}

    <div class="grid gap-4 lg:grid-cols-3">
      <section class="card lg:col-span-2" aria-label="Expense details">
        <div class="mb-4 flex flex-wrap items-center gap-2">
          <StatusChip status={e.status} />
          {#if e.status === "posted" || e.status === "reversed"}<StatusChip status={e.paymentStatus} />{/if}
        </div>
        {#if editing}
          <ExpenseForm
            {...res.data.lookups}
            update={e.id}
            initial={{ ...e, vendorId: e.vendorId, dueDate: e.dueDate, notes: e.notes }}
            submitLabel="Save changes"
            onsaved={async () => {
              editing = false;
              await res.load({ keepData: true });
            }}
            oncancel={() => (editing = false)}
          />
        {:else}
          <dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt class="text-slate-500">Amount (including tax)</dt><dd class="text-xl font-semibold"><Money value={e.amount} /> <span class="text-sm font-normal text-slate-500">{e.currency}</span></dd></div>
            <div><dt class="text-slate-500">Tax portion</dt><dd><Money value={e.taxAmount} /></dd></div>
            <div><dt class="text-slate-500">Category</dt><dd>{e.categoryName}</dd></div>
            <div><dt class="text-slate-500">Vendor</dt><dd>{e.vendorName ?? "None"}</dd></div>
            <div><dt class="text-slate-500">Expense date</dt><dd>{formatDate(e.expenseDate)}</dd></div>
            <div><dt class="text-slate-500">Due date</dt><dd>{e.dueDate ? formatDate(e.dueDate) : "None"}</dd></div>
            <div><dt class="text-slate-500">Payment method</dt><dd>{methodLabel(e.paymentMethod)}</dd></div>
            <div><dt class="text-slate-500">Paid from</dt><dd>{e.paidFromBankName ?? "Not selected (payables)"}</dd></div>
            <div><dt class="text-slate-500">Created by</dt><dd>{e.createdByName}</dd></div>
            <div>
              <dt class="text-slate-500">Journal entry</dt>
              <dd>{#if e.journalId}<a class="text-brand-700 hover:underline" href="/journals/{e.journalId}" data-testid="journal-link">{e.journalNumber}</a>{:else}Not posted{/if}</dd>
            </div>
            {#if e.notes}<div class="sm:col-span-2"><dt class="text-slate-500">Notes</dt><dd class="whitespace-pre-wrap">{e.notes}</dd></div>{/if}
          </dl>
        {/if}

        {#if !editing}
          <div class="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4" data-testid="expense-actions">
            {#if (e.status === "draft" || e.status === "rejected") && ctx.can("expenses.write")}
              <button class="btn-secondary" onclick={() => (editing = true)} disabled={busy}>Edit</button>
              <button class="btn-primary" onclick={submit} disabled={busy}>Submit for approval</button>
            {/if}
            {#if e.status === "submitted" && ctx.can("expenses.approve")}
              <button class="btn-primary" onclick={approve} disabled={busy || blockedSelfApproval} title={blockedSelfApproval ? "You created or submitted this expense; another person must approve it." : ""}>Approve</button>
              <button class="btn-secondary" onclick={() => (rejectOpen = true)} disabled={busy || blockedSelfApproval}>Reject</button>
            {/if}
            {#if e.status === "approved" && ctx.can("expenses.post")}
              <button class="btn-primary" onclick={() => { postingDate = ""; postOpen = true; }} disabled={busy}>Post to ledger</button>
            {/if}
            {#if e.status === "posted" && e.paymentStatus === "unpaid" && ctx.can("expenses.post")}
              <button class="btn-primary" onclick={() => { payBank = res.data?.lookups.banks.find((b) => b.isActive)?.id ?? ""; payOpen = true; }} disabled={busy}>Record payment</button>
            {/if}
            {#if e.status === "posted" && e.journalId}
              <a class="btn-secondary" href="/journals/{e.journalId}">View journal (reverse from there)</a>
            {/if}
          </div>
          {#if e.status === "submitted" && blockedSelfApproval && ctx.can("expenses.approve")}
            <p class="mt-2 text-xs text-slate-500">Separation of duties: you created or submitted this expense, so another approver must handle it. An owner or admin can allow self-approval in Settings.</p>
          {/if}
        {/if}
      </section>

      <div class="space-y-4">
        <section class="card" aria-label="History">
          <h2 class="mb-2 text-base font-semibold">History</h2>
          <ol class="space-y-2 text-sm" data-testid="expense-history">
            {#each e.events as ev (ev.id)}
              <li class="border-l-2 border-slate-200 pl-3">
                <p class="font-medium">{actionLabel(ev.action)} <span class="font-normal text-slate-500">by {ev.actorName}</span></p>
                {#if ev.note}<p class="text-slate-700">“{ev.note}”</p>{/if}
                <p class="text-xs text-slate-500">{formatDateTime(ev.createdAt)}</p>
              </li>
            {/each}
          </ol>
        </section>
        <section class="card" aria-label="Attachments">
          <h2 class="mb-1 text-base font-semibold">Attachments</h2>
          <p class="mb-2 text-xs text-slate-500">Only the file name, type and size are recorded. The file itself is not uploaded or stored.</p>
          {#if e.attachments.length === 0}<p class="text-sm text-slate-500">None.</p>{/if}
          <ul class="space-y-1 text-sm">{#each e.attachments as a (a.id)}<li>{a.fileName} <span class="text-xs text-slate-500">({a.contentType}, {a.sizeBytes} bytes)</span></li>{/each}</ul>
          {#if (e.status === "draft" || e.status === "rejected") && ctx.can("expenses.write")}
            <label class="btn-secondary mt-3 cursor-pointer text-xs">Record an attachment<input type="file" class="sr-only" accept="application/pdf,image/png,image/jpeg" onchange={attach} /></label>
          {/if}
        </section>
      </div>
    </div>
  {/if}
</RequireCompany>

<Modal bind:open={rejectOpen} title="Reject expense">
  <label class="block"><span class="label">Reason (required, kept in the history)</span><textarea class="input" rows="3" maxlength="500" bind:value={rejectReason} name="reason"></textarea></label>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (rejectOpen = false)}>Cancel</button>
    <button class="btn-danger" onclick={reject} disabled={busy || rejectReason.trim() === ""}>Reject</button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={postOpen} title="Post this expense to the ledger?" confirmLabel="Post" {busy} onconfirm={post}>
  {#if e}
    <p>A journal entry of <strong><Money value={e.amount} /> {e.currency}</strong> will be created and posted:</p>
    <p class="rounded bg-slate-50 p-2 text-xs">
      Debit <strong>{e.categoryName}</strong> {#if e.taxAmount !== "0.0000" && res.data?.company.inputTaxAccountId}(and input tax){/if}
      · Credit <strong>{e.paidFromBankName ?? "Accounts payable"}</strong>
    </p>
    <label class="block"><span class="label">Posting date <span class="font-normal text-slate-500">(optional, defaults to the expense date; decides the accounting period)</span></span><input class="input" type="date" bind:value={postingDate} name="postingDate" /></label>
    <p class="text-xs text-slate-500">Posted entries cannot be edited. A mistake is corrected with a linked reversal.</p>
  {/if}
</ConfirmDialog>

<ConfirmDialog bind:open={payOpen} title="Record payment" confirmLabel="Post payment" {busy} onconfirm={pay}>
  {#if e && res.data}
    <p>Pay <strong><Money value={e.amount} /> {e.currency}</strong> from a bank account. This posts Dr Accounts payable / Cr the bank's ledger account and does not change the expense amount.</p>
    <label class="block"><span class="label">Bank account</span>
      <select class="input" bind:value={payBank} name="payBank">
        {#each res.data.lookups.banks.filter((b) => b.isActive) as b (b.id)}<option value={b.id}>{b.name} {b.accountMask}</option>{/each}
      </select></label>
    <label class="block"><span class="label">Payment date</span><input class="input" type="date" bind:value={payDate} name="payDate" /></label>
  {/if}
</ConfirmDialog>
