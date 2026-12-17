# Contributing

Thanks for looking. This is a portfolio project, but issues and pull requests are welcome.

1. `bun install`, then `bun run lint && bun run typecheck && bun run test && bun run build` must pass.
2. Anything that changes what the app sends to or expects from the API must match [docs/API_CONTRACT.md](docs/API_CONTRACT.md),
   which is a copy of the backend's `docs/API.md`. If the backend changes, copy the new file over this one in the same
   change; CI diffs the two.
3. Money is a string. Never parse an amount with `Number()` or `parseFloat()`, and never add amounts with `+`. Use `money.ts`.
4. Every figure shown must come from the API. Do not recompute totals, balances or report lines in the browser.
5. Add a test with the change. A component or unit test for logic and states; an end-to-end step for a new flow. Do not
   weaken an assertion or replace a real flow with a mock to get a green run.
6. Never commit secrets, `.env` files, real financial data or personal data. Demo data stays clearly labelled synthetic.
7. No backend source code or private configuration belongs in this repository.

Style: Biome formats TypeScript, `svelte-check` must report zero warnings, and components use Svelte 5 runes.
