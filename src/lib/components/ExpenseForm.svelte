<script lang="ts">
  import { untrack } from "svelte";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type ExpenseInput } from "#lib/api/index.ts";
  import type { BankAccount, Category, Vendor } from "#lib/api/schemas.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { today } from "#lib/format.ts";
  import { PAYMENT_METHODS } from "#lib/labels.ts";
  import { isMoneyInput, toUnits } from "#lib/money.ts";

  let {
    initial,
    categories,
    vendors,
    banks,
    submitLabel = "Save draft",
    onsaved,
    oncancel,
    update,
  }: {
    initial?: Partial<ExpenseInput>;
    categories: Category[];
    vendors: Vendor[];
    banks: BankAccount[];
    submitLabel?: string;
    onsaved: (e: { id: string }) => void;
    oncancel?: () => void;
    /** When set, the form edits that expense instead of creating a new one. */
    update?: string;
  } = $props();

  // The form edits its own copy: later changes to the prop must not overwrite what the user is typing.
  const init = untrack(() => initial);
  let categoryId = $state(init?.categoryId ?? "");
  let vendorId = $state(init?.vendorId ?? "");
  let description = $state(init?.description ?? "");
  let expenseDate = $state(init?.expenseDate ?? today());
  let dueDate = $state(init?.dueDate ?? "");
  let amount = $state(init?.amount && init.amount !== "" ? init.amount.replace(/\.?0+$/, "") : "");
  let taxAmount = $state(init?.taxAmount && !/^0(\.0+)?$/.test(init.taxAmount) ? init.taxAmount.replace(/\.?0+$/, "") : "");
  let paymentMethod = $state(init?.paymentMethod ?? "bank_transfer");
  let paidFromBankAccountId = $state(init?.paidFromBankAccountId ?? "");
  let notes = $state(init?.notes ?? "");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));

  // Client-side checks only guide the user; the API validates everything again.
  const problems = $derived.by(() => {
    const p: string[] = [];
    if (amount !== "" && !isMoneyInput(amount)) p.push("Amount must be a number with at most 4 decimals.");
    else if (amount !== "" && toUnits(amount) === 0n) p.push("Amount must be greater than zero.");
    if (taxAmount !== "" && !isMoneyInput(taxAmount)) p.push("Tax must be a number with at most 4 decimals.");
    else if (isMoneyInput(amount) && isMoneyInput(taxAmount || "0") && toUnits(taxAmount || "0") > toUnits(amount)) p.push("Tax cannot exceed the amount.");
    if (dueDate && dueDate < expenseDate) p.push("Due date cannot be before the expense date.");
    return p;
  });
  const valid = $derived(!!categoryId && description.trim() !== "" && amount !== "" && isMoneyInput(amount) && problems.length === 0);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!valid) return;
    busy = true;
    error = null;
    const body: ExpenseInput = {
      vendorId: vendorId || null,
      categoryId,
      description: description.trim(),
      expenseDate,
      dueDate: dueDate || null,
      amount,
      taxAmount: taxAmount || "0",
      currency: ctx.currency,
      paymentMethod,
      paidFromBankAccountId: paidFromBankAccountId || null,
      notes,
    };
    try {
      const saved = update ? await api.expenses.update(ctx.cid, update, body) : await api.expenses.create(ctx.cid, body);
      onsaved(saved);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<form class="space-y-4" onsubmit={submit} data-testid="expense-form">
  {#if error}<ErrorBanner {error} />{/if}
  <div class="grid gap-4 sm:grid-cols-2">
    <label class="block sm:col-span-2"><span class="label">Description</span><input class="input" name="description" required maxlength="500" bind:value={description} />{#if fields.description}<span class="text-xs text-red-700">{fields.description}</span>{/if}</label>
    <label class="block"><span class="label">Category</span>
      <select class="input" name="category" required bind:value={categoryId}>
        <option value="">Select a category</option>
        {#each categories.filter((c) => c.isActive) as c (c.id)}<option value={c.id}>{c.name} → {c.accountCode}</option>{/each}
      </select></label>
    <label class="block"><span class="label">Vendor <span class="font-normal text-slate-500">(optional)</span></span>
      <select class="input" name="vendor" bind:value={vendorId}>
        <option value="">No vendor</option>
        {#each vendors.filter((v) => v.isActive) as v (v.id)}<option value={v.id}>{v.name}</option>{/each}
      </select></label>
    <label class="block"><span class="label">Expense date</span><input class="input" type="date" name="expenseDate" required bind:value={expenseDate} /><span class="text-xs text-slate-500">The business date on the invoice or receipt.</span></label>
    <label class="block"><span class="label">Due date <span class="font-normal text-slate-500">(optional)</span></span><input class="input" type="date" name="dueDate" bind:value={dueDate} /></label>
    <label class="block"><span class="label">Amount ({ctx.currency}, including tax)</span><input class="input num" inputmode="decimal" name="amount" required placeholder="0.00" bind:value={amount} />{#if fields.amount}<span class="text-xs text-red-700">{fields.amount}</span>{/if}</label>
    <label class="block"><span class="label">Of which tax <span class="font-normal text-slate-500">(optional)</span></span><input class="input num" inputmode="decimal" name="taxAmount" placeholder="0.00" bind:value={taxAmount} /><span class="text-xs text-slate-500">Entered by you; LedgerLeaf does not calculate tax.</span></label>
    <label class="block"><span class="label">Payment method</span>
      <select class="input" name="paymentMethod" bind:value={paymentMethod}>{#each PAYMENT_METHODS as [v, l] (v)}<option value={v}>{l}</option>{/each}</select></label>
    <label class="block"><span class="label">Paid from <span class="font-normal text-slate-500">(optional)</span></span>
      <select class="input" name="paidFrom" bind:value={paidFromBankAccountId}>
        <option value="">Not paid yet (goes to payables)</option>
        {#each banks.filter((b) => b.isActive) as b (b.id)}<option value={b.id}>{b.name} {b.accountMask}</option>{/each}
      </select></label>
    <label class="block sm:col-span-2"><span class="label">Notes</span><textarea class="input" name="notes" rows="2" maxlength="1000" bind:value={notes}></textarea></label>
  </div>
  {#each problems as p (p)}<p class="text-sm text-red-700" role="alert">{p}</p>{/each}
  <div class="flex justify-end gap-2">
    {#if oncancel}<button type="button" class="btn-secondary" onclick={oncancel}>Cancel</button>{/if}
    <button class="btn-primary" disabled={busy || !valid}>{busy ? "Saving…" : submitLabel}</button>
  </div>
</form>
