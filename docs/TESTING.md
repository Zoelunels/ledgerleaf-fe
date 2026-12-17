# Testing

| Layer | Where | What it proves |
| --- | --- | --- |
| Contract | `tests/unit/contract.test.ts` | Every request the `api` object can make is documented in `docs/API_CONTRACT.md` |
| Schemas | `tests/unit/models.test.ts` | 29 real API responses (`tests/fixtures`) satisfy the zod schemas; money fields are strings |
| Units | `tests/unit/models.test.ts` | Money parsing, exact sums and formatting; CSV quoting and formula guard; permission matrix |
| Components | `tests/unit/components.test.ts` | Journal editor live balance and refusal to post; overview, list, report, reconciliation and audit pages incl. error, empty and role states |
| End to end | `tests/e2e/journey.spec.ts` | An 18-step journey in a real browser against the real backend and PostgreSQL, nothing mocked |
| Screenshots | `tests/e2e/screenshots.spec.ts` | Captures the README images from the synthetic demo company; skipped unless `E2E_SCREENSHOTS` is set |

```powershell
bun run lint; bun run typecheck; bun run test; bun run build
```

## The fixtures
`tests/fixtures/*.json` are responses recorded from `ledgerleaf-be` seeded with its deterministic synthetic demo company.
The sign-in token is replaced with `REDACTED-TOKEN`. They are data, not mocks of behaviour: component tests feed them
through the real zod schemas and real components, and replace only the network call.

## End-to-end tests
They need the private backend running with PostgreSQL. In CI the workflow checks out `ledgerleaf-be` with a read-only
deploy key (secret `BACKEND_DEPLOY_KEY`), starts it with Docker Compose, seeds it, and runs Playwright. Locally:

1. Start `ledgerleaf-be` (`docker compose up -d --build --wait`, then `docker compose run --rm seed`) with
   `CORS_ORIGINS=http://localhost:5173`. Raise `LOGIN_RATE_LIMIT` if you run the suite repeatedly (the default is 10 a minute).
2. `bunx playwright install chromium` (or set `PW_CHANNEL=msedge` or `chrome` to use an installed browser).
3. `bun run e2e`. Set `E2E_API_URL` if the API is not on `http://localhost:8080`.
4. For the screenshots also set `E2E_SCREENSHOTS=docs/screenshots` and `E2E_DEMO_PASSWORD` (the backend's `SEED_DEMO_PASSWORD`).

### The journey
Each run registers fresh users (the emails are unique per run) so it can be repeated against the same database. The
amounts were worked out by hand and the test asserts them:

1. A new user registers and is asked to set up a company. 2. Creates it with the default chart. 3. Adds an account and an
expense category. 4. An unbalanced journal cannot be posted; a balanced one can. 5. Adds a bank account with an opening
balance (opening journal, masked number). 6. Creates a vendor and an expense, submits it. 7. The owner cannot approve their
own expense. 8. A second person is added as Approver, signs in separately, cannot create journals or read the audit log,
and approves. 9. The owner posts the expense: one linked, balanced journal; it cannot be posted twice. 10. The general
ledger shows the posting. 11. The expense is paid from the bank. 12. A bank CSV is imported with an error row; importing
it again finds only duplicates. 13. The bank fee is recorded as a journal. 14. Each suggested match is confirmed by a
click; a statement reconciliation balances and is completed. 15. Trial balance balances; net income is -715,000; assets
equal liabilities plus equity (9,285,000). 16. A posted journal is reversed once, with a reason; the report changes to
-700,000. 17. The audit log shows who did what and contains no password or full account number. 18. A different user gets
`404` for the company on every endpoint tried and `401` without a token.

## What is not tested
Narrow viewports and screen readers are not covered by automated tests. Visual regressions are not tracked (screenshots are
documentation, not assertions). Performance has not been benchmarked and nothing here claims any figure.
