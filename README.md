# LedgerLeaf: web application

LedgerLeaf is an expense management, double-entry accounting and bank reconciliation system for a small business. This
public repository holds the **SvelteKit web application**. The API (`ledgerleaf-be`: Bun, Hono, PostgreSQL) is a private
repository; its HTTP contract is published here as [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

LedgerLeaf is a portfolio project. It is not hosted anywhere; you run it locally. It is **not** certified accounting or
tax software, makes no compliance claims, and should not be used to keep real statutory books.

![Overview](docs/screenshots/01-overview.png)

| Journal editor with live balance check | Reconciliation |
| --- | --- |
| ![Journal editor](docs/screenshots/06-journal-editor-unbalanced.png) | ![Reconciliation](docs/screenshots/10-reconciliation.png) |

| Trial balance | Balance sheet |
| --- | --- |
| ![Trial balance](docs/screenshots/11-trial-balance.png) | ![Balance sheet](docs/screenshots/13-balance-sheet.png) |

The screenshots show the demo company "Kopi Senja Demo (synthetic data)". Every vendor, amount and bank row in it is
invented, and the app labels it with a "Demo data" badge on every page.

## What it does

- **Expenses**: draft, submit, approve or reject, post, pay. Posting creates exactly one linked, balanced journal entry.
  The person who created or submitted an expense cannot approve it unless the company explicitly allows that.
- **Vendors**, **chart of accounts** (tree, header accounts, deactivate, delete only when unused).
- **Journal entries**: an editor with a live debit/credit total that uses exact decimal arithmetic and refuses to post an
  unbalanced entry; posted entries are read-only and corrected only with a linked, audited reversal.
- **General ledger** with opening, running and closing balances; CSV export.
- **Banking**: bank accounts (the number is masked, no credentials), CSV statement import with preview, duplicate detection
  and a row-error summary. Importing never creates journals.
- **Reconciliation**: confirm suggested matches or pick a pair yourself, one to one with exactly equal amounts; unmatch with
  a recorded reason; statement-ending-balance sessions that can only be completed when the books and statement agree.
- **Reports** from posted entries only: trial balance, profit and loss, balance sheet (with an assets = liabilities + equity
  check), CSV export and print. A cash flow statement is not provided (see the backend REPORTING document).
- **Audit log**, **settings** (company, members and roles, accounting periods, expense categories).
- Controls are hidden or disabled for roles that cannot use them (owner, admin, accountant, approver, viewer). The API
  enforces every rule regardless; the UI never decides what is allowed.

Every figure on screen comes from the API. Amounts are decimal strings end to end and are never converted to JavaScript
numbers.

## Run it locally

You need [Bun](https://bun.sh) 1.4 and a running `ledgerleaf-be` (Docker Compose is the easiest way; it needs access to
the private backend repository).

```powershell
bun install
bun run dev
```

Open http://localhost:5173. The API base URL comes from `VITE_API_URL` (default `http://localhost:8080`; see
[.env.example](.env.example)). Register an account and create a company, or sign in to the seeded demo company
(`demo@ledgerleaf.local`, with the password you gave the backend's `SEED_DEMO_PASSWORD`).

The backend must list the app's origin in its `CORS_ORIGINS` (`http://localhost:5173` for `bun run dev`).

| Command | Purpose |
| --- | --- |
| `bun run dev` | Vite dev server |
| `bun run build` | Static build into `build/` (adapter-static, SPA fallback) |
| `bun run lint` | Biome |
| `bun run typecheck` | `svelte-kit sync` and `svelte-check` (warnings fail) |
| `bun run test` | Vitest unit and component tests |
| `bun run e2e` | Playwright against a real backend, see [docs/TESTING.md](docs/TESTING.md) |

Docker: `docker build --build-arg VITE_API_URL=http://localhost:8080 -t ledgerleaf-fe .` serves the build with
unprivileged nginx on port 8080 (read-only filesystem compatible, hashed CSP, `/healthz`).

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): structure, data flow, state
- [docs/DESIGN_DECISIONS.md](docs/DESIGN_DECISIONS.md): why it is built this way, and the trade-offs
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md): the backend's HTTP contract (kept identical to the backend's copy; CI checks it)
- [docs/TESTING.md](docs/TESTING.md): what is tested and how to run it
- [CONTRIBUTING.md](CONTRIBUTING.md)

## Known limitations

- No hosted deployment. Nothing here has been deployed to the internet.
- The session token lives in `sessionStorage`, so a script injected into the page could read it (mitigated by a strict
  CSP, no third-party scripts and no HTML injection; see DESIGN_DECISIONS).
- Expense attachments record metadata only (name, type, size); file contents are not stored.
- No cash flow statement, no year-end closing entry (the balance sheet shows "net income to date"), one currency per company,
  no tax calculation or filing.
- Layout is tested on a desktop viewport; narrow screens work but are not covered by automated tests.

## License

MIT. See [LICENSE](LICENSE).
