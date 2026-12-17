<script lang="ts">
  import { goto } from "$app/navigation";
  import { session } from "#lib/session.svelte.ts";

  $effect(() => {
    void goto(session.token ? "/overview" : "/login", { replaceState: true });
  });
</script>
