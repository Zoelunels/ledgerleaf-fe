<script lang="ts">
  import { formatMoney, isNegative } from "#lib/money.ts";

  /** Shows an amount exactly as the API sent it (a decimal string), grouped for reading. Never converts to a number. */
  let { value, muted = false, warnNegative = false }: { value: string | null | undefined; muted?: boolean; warnNegative?: boolean } =
    $props();
  const text = $derived(formatMoney(value));
  const neg = $derived(warnNegative && !!value && isNegative(value));
</script>

<span class="num {muted ? 'text-slate-400' : ''} {neg ? 'text-red-700' : ''}" data-amount={value ?? ""}>{text}</span>
