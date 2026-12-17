<script lang="ts">
  import { formatMoney } from "#lib/money.ts";
  import { formatMonth } from "#lib/format.ts";

  /**
   * Revenue and expenses per month. Bar heights come from the API's decimal strings; the only arithmetic is the
   * pixel scaling (a picture, not a figure), and every bar carries its exact value as text for hover and screen readers.
   */
  let { points }: { points: { month: string; revenue: string; expenses: string }[] } = $props();

  const W = 560;
  const H = 200;
  const PAD = { l: 8, r: 8, t: 12, b: 28 };
  const max = $derived(Math.max(1, ...points.flatMap((p) => [Number(p.revenue), Number(p.expenses)])));
  const slot = $derived((W - PAD.l - PAD.r) / Math.max(1, points.length));
  const bar = (v: string) => Math.max(0, (Number(v) / max) * (H - PAD.t - PAD.b));
  let hover = $state<number | null>(null);
</script>

<figure class="w-full" aria-label="Revenue and expenses by month">
  <div class="mb-2 flex gap-4 text-xs text-slate-600">
    <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-sm bg-series-1"></span>Revenue</span>
    <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-sm bg-series-2"></span>Expenses</span>
  </div>
  <svg viewBox="0 0 {W} {H}" class="h-auto w-full" role="img" aria-label="Bar chart of revenue and expenses for the last months">
    <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="#cbd5e1" />
    {#each points as p, i (p.month)}
      {@const x = PAD.l + i * slot}
      {@const bw = Math.min(26, slot / 2 - 4)}
      <g role="presentation" onpointerenter={() => (hover = i)} onpointerleave={() => (hover = null)}>
        <rect x={x} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill={hover === i ? "#f1f5f9" : "transparent"} />
        <rect x={x + slot / 2 - bw - 1} y={H - PAD.b - bar(p.revenue)} width={bw} height={bar(p.revenue)} rx="3" fill="var(--color-series-1)"><title>{formatMonth(p.month)} revenue {formatMoney(p.revenue)}</title></rect>
        <rect x={x + slot / 2 + 1} y={H - PAD.b - bar(p.expenses)} width={bw} height={bar(p.expenses)} rx="3" fill="var(--color-series-2)"><title>{formatMonth(p.month)} expenses {formatMoney(p.expenses)}</title></rect>
        <text x={x + slot / 2} y={H - 10} text-anchor="middle" font-size="11" fill="#475569">{formatMonth(p.month).split(" ")[0]}</text>
      </g>
    {/each}
  </svg>
  <div class="mt-1 min-h-5 text-xs text-slate-600" aria-live="polite">
    {#if hover !== null && points[hover]}
      {formatMonth(points[hover]!.month)}: revenue <span class="num">{formatMoney(points[hover]!.revenue)}</span>, expenses
      <span class="num">{formatMoney(points[hover]!.expenses)}</span>
    {/if}
  </div>
  <details class="mt-1 text-xs text-slate-600">
    <summary class="cursor-pointer">Show as table</summary>
    <table class="mt-2 w-full">
      <thead><tr><th class="th">Month</th><th class="th text-right">Revenue</th><th class="th text-right">Expenses</th></tr></thead>
      <tbody>
        {#each points as p (p.month)}
          <tr><td class="td">{formatMonth(p.month)}</td><td class="td num">{formatMoney(p.revenue)}</td><td class="td num">{formatMoney(p.expenses)}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</figure>
