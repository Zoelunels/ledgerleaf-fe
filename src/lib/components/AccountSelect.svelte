<script lang="ts">
  import type { Account } from "#lib/api/schemas.ts";

  let {
    accounts,
    value = $bindable(""),
    id,
    label = "Account",
    types,
    placeholder = "Select an account",
    required = false,
    disabled = false,
  }: {
    accounts: Account[];
    value?: string;
    id?: string;
    label?: string;
    types?: string[];
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
  } = $props();

  // Only active accounts without sub-accounts can be posted to; the API enforces the same rule.
  const options = $derived(
    accounts
      .filter((a) => a.isActive && !a.hasChildren && (!types || types.includes(a.type)))
      .sort((x, y) => x.code.localeCompare(y.code)),
  );
</script>

<select {id} class="input" aria-label={label} bind:value {required} {disabled}>
  <option value="">{placeholder}</option>
  {#each options as a (a.id)}
    <option value={a.id}>{a.code} · {a.name}</option>
  {/each}
</select>
