<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import type { AuditEntry } from "#lib/api/schemas.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireCompany from "#lib/components/RequireCompany.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDateTime } from "#lib/format.ts";
  import { actionLabel, ROLE_LABEL } from "#lib/labels.ts";

  let entityType = $state("");
  let action = $state("");
  let items = $state<AuditEntry[]>([]);
  let next = $state<string | number | null>(null);
  let loading = $state(false);
  let error = $state<unknown>(null);
  let loaded = $state(false);

  async function load(more = false) {
    loading = true;
    error = null;
    try {
      const page = await api.audit.list(ctx.cid, { entityType, action, before: more ? (next ?? undefined) : undefined, limit: 50 });
      items = more ? [...items, ...page.items] : page.items;
      next = page.nextBefore;
      loaded = true;
    } catch (err) {
      error = err;
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    if (ctx.cid && ctx.can("audit.read")) {
      void load();
    }
  });
  const pretty = (v: unknown) => (v === null || v === undefined ? "" : JSON.stringify(v, null, 2));
</script>

<PageHeader title="Audit Logs" subtitle="An append-only record of who did what and when. It never contains passwords, tokens or full bank account numbers." />
<RequireCompany>
  {#if !ctx.can("audit.read")}
    <EmptyState title="Your role cannot view the audit log" text="Owners, admins and accountants can. Ask one of them if you need to see an entry." />
  {:else}
    <div class="mb-4 flex flex-wrap items-end gap-3" role="search">
      <label class="text-sm"><span class="label">Entity</span>
        <select class="input w-44" bind:value={entityType} aria-label="Entity filter">
          <option value="">All</option>
          {#each ["journal", "expense", "account", "period", "reconciliation", "bank_account", "bank_import", "vendor", "company", "member"] as t (t)}<option value={t}>{actionLabel(t)}</option>{/each}
        </select></label>
      <label class="text-sm"><span class="label">Action</span><input class="input w-56" placeholder="for example journal.reversed" bind:value={action} /></label>
    </div>
    {#if error}
      <ErrorBanner {error} retry={() => load()} />
    {:else if !loaded}
      <Loading rows={5} />
    {:else if items.length === 0}
      <EmptyState title="No audit entries match" text="Change the filters to see more." />
    {:else}
      <div class="card overflow-x-auto p-0">
        <table class="w-full min-w-[40rem]" data-testid="audit-table">
          <thead><tr><th class="th">When</th><th class="th">Who</th><th class="th">Action</th><th class="th">Entity</th><th class="th">Details</th></tr></thead>
          <tbody>
            {#each items as a (a.id)}
              <tr>
                <td class="td whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                <td class="td">{a.actorName ?? "System"}{#if a.actorRole} <span class="text-xs text-slate-500">({ROLE_LABEL[a.actorRole] ?? a.actorRole})</span>{/if}</td>
                <td class="td font-medium">{actionLabel(a.action)}</td>
                <td class="td text-slate-600">{a.entityType}{#if a.entityId}<span class="block font-mono text-[10px] text-slate-400">{a.entityId}</span>{/if}</td>
                <td class="td">
                  {#if a.before || a.after}
                    <details><summary class="cursor-pointer text-xs text-brand-700">Before and after</summary>
                      <pre class="mt-1 max-w-xs overflow-x-auto rounded bg-slate-50 p-2 text-[11px]">{pretty(a.before)}{a.before && a.after ? "\n→\n" : ""}{pretty(a.after)}</pre></details>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if next !== null}<div class="mt-3 text-center"><button class="btn-secondary" disabled={loading} onclick={() => load(true)}>{loading ? "Loading…" : "Load older entries"}</button></div>{/if}
    {/if}
  {/if}
</RequireCompany>
