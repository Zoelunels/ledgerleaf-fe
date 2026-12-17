<script lang="ts">
  import { EXPENSE_STATUS_LABEL, STATUS_STYLE } from "#lib/labels.ts";

  let { status, label }: { status: string; label?: string } = $props();
  const text = $derived(label ?? EXPENSE_STATUS_LABEL[status] ?? status.charAt(0).toUpperCase() + status.slice(1));
</script>

<span class="chip {STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-700'}" data-status={status}>{text}</span>
