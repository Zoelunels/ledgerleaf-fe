<script lang="ts">
  import "../app.css";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { DEMO_NOTE, ROLE_LABEL } from "#lib/labels.ts";
  import { session } from "#lib/session.svelte.ts";

  let { children } = $props();

  const PUBLIC = ["/login", "/register"];
  const NAV = [
    { href: "/overview", label: "Overview" },
    { href: "/expenses", label: "Expenses" },
    { href: "/vendors", label: "Vendors" },
    { href: "/accounts", label: "Chart of Accounts" },
    { href: "/journals", label: "Journal Entries" },
    { href: "/ledger", label: "General Ledger" },
    { href: "/banking", label: "Banking" },
    { href: "/reconciliation", label: "Reconciliation" },
    { href: "/reports", label: "Reports" },
    { href: "/audit", label: "Audit Logs" },
    { href: "/settings", label: "Settings" },
  ];

  const isPublic = $derived(PUBLIC.includes(page.url.pathname));

  $effect(() => {
    if (!session.token && !isPublic) void goto("/login");
    if (session.token && !ctx.loaded && !ctx.loading && !ctx.error && !isPublic) void ctx.load();
  });

  function logout() {
    session.clear();
    ctx.reset();
    void goto("/login");
  }
  let navOpen = $state(false);
</script>

{#if isPublic}
  {@render children()}
{:else if session.token}
  <div class="flex min-h-screen">
    <aside class="fixed inset-y-0 left-0 z-40 w-56 -translate-x-full overflow-y-auto border-r border-slate-200 bg-white transition md:translate-x-0 {navOpen ? 'translate-x-0' : ''}">
      <a href="/overview" class="flex items-center gap-2 px-5 py-4 text-lg font-semibold text-brand-800">
        <img src="/favicon.svg" alt="" class="h-7 w-7" /> LedgerLeaf
      </a>
      <nav aria-label="Main" class="px-3 pb-28">
        <ul class="space-y-0.5">
          {#each NAV as item (item.href)}
            {@const active = page.url.pathname === item.href || page.url.pathname.startsWith(`${item.href}/`)}
            <li>
              <a href={item.href} onclick={() => (navOpen = false)} aria-current={active ? "page" : undefined}
                class="block rounded-lg px-3 py-2 text-sm font-medium {active ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100'}">{item.label}</a>
            </li>
          {/each}
        </ul>
      </nav>
      <div class="fixed bottom-0 left-0 w-56 border-t border-slate-200 bg-white p-4 text-xs text-slate-500">
        <p class="truncate font-medium text-slate-700">{session.user?.name}</p>
        <p class="truncate" data-testid="role">{ctx.role ? ROLE_LABEL[ctx.role] : ""}</p>
        <button class="mt-2 text-brand-700 hover:underline" onclick={logout}>Sign out</button>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col md:pl-56">
      <header class="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur md:px-6">
        <button class="btn-ghost px-2 md:hidden" aria-label="Open navigation" onclick={() => (navOpen = !navOpen)}>☰</button>
        {#if ctx.companies.length}
          <label class="flex items-center gap-2 text-sm">
            <span class="text-slate-500">Company</span>
            <select class="input w-auto py-1.5" aria-label="Company" value={ctx.cid} onchange={(e) => ctx.select(e.currentTarget.value)}>
              {#each ctx.companies as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
            </select>
          </label>
          <span class="chip bg-slate-100 text-slate-700" title="Base currency: every posting in this company uses it">{ctx.currency}</span>
        {/if}
        {#if ctx.company?.isDemo}
          <span class="chip ml-auto bg-amber-100 text-amber-900" title={DEMO_NOTE} data-testid="demo-badge">Demo data</span>
        {/if}
      </header>
      {#if ctx.company?.isDemo}
        <p class="border-b border-amber-200 bg-amber-50 px-6 py-1.5 text-xs text-amber-900">{DEMO_NOTE}</p>
      {/if}
      <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">
        {#if ctx.error}
          <ErrorBanner error={ctx.error} retry={() => ctx.load()} />
        {:else}
          {@render children()}
        {/if}
      </main>
    </div>
  </div>
{/if}
