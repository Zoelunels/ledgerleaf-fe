<script lang="ts">
  import { goto } from "$app/navigation";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { session } from "#lib/session.svelte.ts";

  let name = $state("");
  let email = $state("");
  let password = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const r = await api.auth.register({ name, email, password });
      session.set(r.token, r.user);
      ctx.reset();
      await goto("/overview");
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Create account · LedgerLeaf</title></svelte:head>
<div class="flex min-h-screen items-center justify-center px-4">
  <form class="card w-full max-w-sm space-y-4" onsubmit={submit}>
    <div class="flex items-center gap-2"><img src="/favicon.svg" alt="" class="h-8 w-8" /><h1 class="text-xl font-semibold">Create your account</h1></div>
    {#if error}<ErrorBanner {error} />{/if}
    <label class="block"><span class="label">Name</span><input class="input" required bind:value={name} autocomplete="name" /></label>
    <label class="block"><span class="label">Email</span><input class="input" type="email" required bind:value={email} autocomplete="email" />{#if fields.email}<span class="text-xs text-red-700">{fields.email}</span>{/if}</label>
    <label class="block"><span class="label">Password</span><input class="input" type="password" required minlength="10" bind:value={password} autocomplete="new-password" />
      <span class="text-xs {fields.password ? 'text-red-700' : 'text-slate-500'}">{fields.password ?? "At least 10 characters with letters and digits."}</span></label>
    <button class="btn-primary w-full" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
    <p class="text-center text-sm text-slate-500">Have an account? <a class="text-brand-700 hover:underline" href="/login">Sign in</a></p>
  </form>
</div>
