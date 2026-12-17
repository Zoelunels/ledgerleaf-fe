<script lang="ts">
  import { untrack } from "svelte";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type JournalInput } from "#lib/api/index.ts";
  import type { Account, Journal } from "#lib/api/schemas.ts";
  import AccountSelect from "#lib/components/AccountSelect.svelte";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { today } from "#lib/format.ts";
  import { formatMoney, fromUnits, isMoneyInput, sumUnits, toUnits } from "#lib/money.ts";

  let {
    accounts,
    journal,
    onsaved,
    oncancel,
  }: { accounts: Account[]; journal?: Journal; onsaved: (j: Journal, posted: boolean) => void; oncancel?: () => void } = $props();

  interface Row {
    key: number;
    accountId: string;
    debit: string;
    credit: string;
    description: string;
  }
  let seq = 0;
  const strip = (s: string) => (/^0+(\.0+)?$/.test(s) ? "" : s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
  const row = (r?: Partial<Row>): Row => ({ key: ++seq, accountId: "", debit: "", credit: "", description: "", ...r });

  // The editor works on its own copy of the draft; it is reloaded from the server after every save.
  const start = untrack(() => journal);
  let transactionDate = $state(start?.transactionDate ?? today());
  let description = $state(start?.description ?? "");
  let reference = $state(start?.reference ?? "");
  let rows = $state<Row[]>(
    start?.lines.length
      ? start.lines.map((l) => row({ accountId: l.accountId, debit: strip(l.debit), credit: strip(l.credit), description: l.description }))
      : [row(), row()],
  );
  let busy = $state(false);
  let error = $state<unknown>(null);
  let postOpen = $state(false);
  const fields = $derived(fieldErrors(error));

  const debitTotal = $derived(sumUnits(rows.map((r) => r.debit)));
  const creditTotal = $derived(sumUnits(rows.map((r) => r.credit)));
  const diff = $derived(debitTotal - creditTotal);
  const badAmounts = $derived(rows.some((r) => (r.debit !== "" && !isMoneyInput(r.debit)) || (r.credit !== "" && !isMoneyInput(r.credit))));
  const used = $derived(rows.filter((r) => r.debit !== "" || r.credit !== "" || r.accountId !== ""));
  const lineProblems = $derived.by(() => {
    const p: string[] = [];
    if (badAmounts) p.push("Amounts must be numbers with at most 4 decimals.");
    for (const r of used) {
      if (!r.accountId) p.push("Every line needs an account.");
      if (isMoneyInput(r.debit) && isMoneyInput(r.credit) && toUnits(r.debit) > 0n && toUnits(r.credit) > 0n)
        p.push("A line is either a debit or a credit, not both.");
      if (r.accountId && !(isMoneyInput(r.debit) && toUnits(r.debit) > 0n) && !(isMoneyInput(r.credit) && toUnits(r.credit) > 0n))
        p.push("A line with an account needs an amount.");
    }
    return [...new Set(p)];
  });
  const balanced = $derived(used.length >= 2 && debitTotal === creditTotal && debitTotal > 0n && lineProblems.length === 0);
  const canSaveDraft = $derived(description.trim() !== "" && lineProblems.length === 0 && !busy);

  // Typing in one side clears the other: a line is a debit or a credit.
  function setDebit(r: Row, v: string) {
    r.debit = v;
    if (v !== "") r.credit = "";
  }
  function setCredit(r: Row, v: string) {
    r.credit = v;
    if (v !== "") r.debit = "";
  }
  const remove = (k: number) => (rows = rows.length > 2 ? rows.filter((r) => r.key !== k) : rows);
  /** Puts the outstanding difference on this line, on the side that balances the entry. */
  function balanceWith(r: Row) {
    const d = debitTotal - (isMoneyInput(r.debit) ? toUnits(r.debit) : 0n);
    const c = creditTotal - (isMoneyInput(r.credit) ? toUnits(r.credit) : 0n);
    if (d > c) {
      r.debit = "";
      r.credit = strip(fromUnits(d - c));
    } else if (c > d) {
      r.credit = "";
      r.debit = strip(fromUnits(c - d));
    }
  }

  const body = (): JournalInput => ({
    transactionDate,
    description: description.trim(),
    reference: reference.trim(),
    lines: used.map((r) => ({ accountId: r.accountId, debit: r.debit || "0", credit: r.credit || "0", description: r.description })),
  });

  async function save(andPost: boolean) {
    busy = true;
    error = null;
    try {
      let j = journal ? await api.journals.replace(ctx.cid, journal.id, body()) : await api.journals.create(ctx.cid, body());
      if (andPost) j = await api.journals.post(ctx.cid, j.id);
      postOpen = false;
      onsaved(j, andPost);
    } catch (err) {
      postOpen = false;
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<form class="space-y-4" onsubmit={(e) => { e.preventDefault(); void save(false); }} data-testid="journal-editor">
  {#if error}<ErrorBanner {error} />{/if}
  <div class="grid gap-4 sm:grid-cols-3">
    <label class="block"><span class="label">Transaction date</span><input class="input" type="date" name="transactionDate" required bind:value={transactionDate} />
      <span class="text-xs text-slate-500">The business date. The posting date (which period it lands in) defaults to this.</span></label>
    <label class="block sm:col-span-2"><span class="label">Description</span><input class="input" name="description" required maxlength="500" bind:value={description} />{#if fields.description}<span class="text-xs text-red-700">{fields.description}</span>{/if}</label>
    <label class="block sm:col-span-3"><span class="label">Reference <span class="font-normal text-slate-500">(optional, for example an invoice number)</span></span><input class="input" name="reference" maxlength="100" bind:value={reference} /></label>
  </div>

  <div class="overflow-x-auto rounded-lg border border-slate-200">
    <table class="w-full min-w-[44rem]">
      <thead><tr><th class="th">Account</th><th class="th w-40 text-right">Debit</th><th class="th w-40 text-right">Credit</th><th class="th">Line note</th><th class="th w-10"><span class="sr-only">Remove</span></th></tr></thead>
      <tbody>
        {#each rows as r, i (r.key)}
          <tr data-testid="journal-line">
            <td class="td"><AccountSelect {accounts} bind:value={r.accountId} label={`Account, line ${i + 1}`} /></td>
            <td class="td"><input class="input num" inputmode="decimal" aria-label={`Debit, line ${i + 1}`} placeholder="0.00" value={r.debit} oninput={(e) => setDebit(r, e.currentTarget.value)} /></td>
            <td class="td"><input class="input num" inputmode="decimal" aria-label={`Credit, line ${i + 1}`} placeholder="0.00" value={r.credit} oninput={(e) => setCredit(r, e.currentTarget.value)} /></td>
            <td class="td"><input class="input" aria-label={`Note, line ${i + 1}`} maxlength="500" bind:value={r.description} /></td>
            <td class="td whitespace-nowrap">
              {#if diff !== 0n}<button type="button" class="btn-ghost px-2 py-1 text-xs" title="Put the difference on this line" onclick={() => balanceWith(r)}>Balance</button>{/if}
              <button type="button" class="btn-ghost px-2 py-1 text-xs" aria-label={`Remove line ${i + 1}`} disabled={rows.length <= 2} onclick={() => remove(r.key)}>✕</button>
            </td>
          </tr>
        {/each}
      </tbody>
      <tfoot>
        <tr class="bg-slate-50 font-medium" data-testid="journal-totals">
          <td class="td">Totals</td>
          <td class="td num" data-testid="total-debit">{formatMoney(fromUnits(debitTotal))}</td>
          <td class="td num" data-testid="total-credit">{formatMoney(fromUnits(creditTotal))}</td>
          <td class="td" colspan="2">
            {#if debitTotal === 0n && creditTotal === 0n}
              <span class="text-slate-500">Enter amounts</span>
            {:else if diff === 0n}
              <span class="text-teal-800" data-testid="balance-state" role="status">✓ Balanced</span>
            {:else}
              <span class="text-red-700" data-testid="balance-state" role="status">Out of balance by {formatMoney(fromUnits(diff < 0n ? -diff : diff))} ({diff > 0n ? "debits exceed credits" : "credits exceed debits"})</span>
            {/if}
          </td>
        </tr>
      </tfoot>
    </table>
  </div>
  {#each lineProblems as p (p)}<p class="text-sm text-red-700" role="alert">{p}</p>{/each}
  <div class="flex flex-wrap items-center justify-between gap-2">
    <button type="button" class="btn-secondary" onclick={() => (rows = [...rows, row()])}>Add line</button>
    <div class="flex gap-2">
      {#if oncancel}<button type="button" class="btn-secondary" onclick={oncancel}>Cancel</button>{/if}
      <button class="btn-secondary" disabled={!canSaveDraft}>Save draft</button>
      {#if ctx.can("journals.post")}
        <button type="button" class="btn-primary" disabled={!canSaveDraft || !balanced} title={balanced ? "" : "Only a balanced entry can be posted"} onclick={() => (postOpen = true)}>Save and post…</button>
      {/if}
    </div>
  </div>
</form>

<ConfirmDialog bind:open={postOpen} title="Post this journal entry?" confirmLabel="Post entry" {busy} onconfirm={() => save(true)}>
  <p>Total <strong class="num">{formatMoney(fromUnits(debitTotal))} {ctx.currency}</strong> debit and credit. After posting the entry is permanent: it cannot be edited or deleted, only corrected with a linked reversal.</p>
</ConfirmDialog>
