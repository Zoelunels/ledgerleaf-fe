# LedgerLeaf API

Versioned REST API. Base path `/api/v1` (health endpoints are unversioned). JSON in, JSON out.
A contract test (`tests/contract.test.ts`) fails when a registered route is missing from this file, or when this file
lists a route that does not exist, so the headings below are exact. The frontend repository keeps a byte-identical copy
as `docs/API_CONTRACT.md`; its CI diffs the two.

## Conventions

**Money** is always a decimal string with at most four decimals, for example `"500000"` in a request and
`"500000.0000"` in a response. JSON numbers are rejected for money fields, because binary floats lose precision. The
database stores `NUMERIC(19,4)`; the service computes with scaled `BigInt`. Signed values (opening balances, statement
balances, reconciliation amounts) may carry a leading `-`.

**Dates** are `YYYY-MM-DD` strings. `transactionDate` is the business date (invoice, receipt). `postingDate` is the
accounting date: it decides the accounting period and every report. It defaults to the transaction date.

**Currency**: each company has one base currency (ISO code). Posting in another currency is rejected.

**Authentication**: `Authorization: Bearer <token>` from `/auth/register` or `/auth/login`. Tokens are HS256 JWTs with a
limited lifetime. Passwords are hashed with argon2id and never returned or logged.

**Tenancy**: every company route takes `:company` (a UUID). A user who is not a member of that company receives `404`,
not `403`, so company ids cannot be probed. Members receive `403` when their role lacks the permission. Permission is
checked **before** the body is validated.

**Roles and permissions**

| Permission | owner | admin | accountant | approver | viewer |
|---|---|---|---|---|---|
| read everything | yes | yes | yes | yes | yes |
| journals, accounts, vendors, expenses (create, edit, submit, post, pay), banking, reconciliation | yes | yes | yes | no | no |
| approve or reject expenses | yes | yes | no | yes | no |
| close accounting periods, read audit log | yes | yes | yes | no | no |
| reopen a closed period | yes | no | no | no | no |
| manage members and company settings | yes | yes | no | no | no |

**Idempotency**: state-changing endpoints that must not run twice accept an `Idempotency-Key` header (8 to 100
characters). The same key with the same request replays the stored response and adds `Idempotent-Replay: true`. The same
key with a different request returns `422 IDEMPOTENCY_KEY_REUSED`. The key is stored in the same database transaction as
the operation, so a failed operation leaves no key behind. Supported on journal post and reverse, expense post and pay,
statement import commit, and reconciliation match and unmatch. (Journal creation is protected differently: an external
source reference is unique per company.)

**Pagination**: most list endpoints take `limit` (1 to 200, default 50) and `offset` and return `{ "items": [...], "limit", "offset" }` (expenses also return `total`). The audit log uses a cursor instead: `before` and `nextBefore`. Short lists (members, periods, categories, bank accounts, imports, matches, sessions) return `{ "items": [...] }` unpaged.

**Errors**: `{ "error": { "code", "message", "requestId", "details"? } }`. For `VALIDATION_ERROR`, `details` is a list of `{ path, message }`.

| HTTP | code | meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | malformed input or a rule violation, with `details` |
| 401 | `UNAUTHENTICATED` | missing, invalid or expired token |
| 403 | `FORBIDDEN` | role lacks the permission, or separation of duties |
| 404 | `NOT_FOUND` | missing, or belongs to a company the caller is not in |
| 409 | `CONFLICT` | duplicate (code, number, active match) |
| 409 | `INVALID_STATE` | the object is not in a state that allows this action |
| 409 | `PERIOD_CLOSED` | the posting date falls in a closed accounting period |
| 422 | `UNBALANCED_JOURNAL` | debits differ from credits, fewer than two lines, or a zero total |
| 422 | `IDEMPOTENCY_KEY_REUSED` | same key, different request |
| 429 | `RATE_LIMITED` | too many requests (`Retry-After` is set) |
| 500 | `INTERNAL` | unexpected error; the message is generic and carries only a request id |

Every response carries `X-Request-Id`.

**Sign convention**: debits and credits are stored as two non-negative columns. A ledger account's *natural balance* is
`debit - credit` for assets and expenses and `credit - debit` for liabilities, equity and revenue. Reports show natural
balances, so a normal account has a positive balance. See `ACCOUNTING_MODEL.md`.

---

## Health

### GET /health
Liveness. `{ "status": "ok" }`.

### GET /health/ready
Readiness: runs `SELECT 1` against PostgreSQL. `503` when the database is unreachable.

## Authentication

### POST /auth/register
Body `{ email, name, password }` (password 10 to 128 characters, with letters and digits). `201 { token, expiresIn, user }`. A duplicate email returns `409`.
Rate limited per client.

### POST /auth/login
Body `{ email, password }`. `200 { token, expiresIn, user }`. Wrong email and wrong password give the same `401`. Rate limited.

### GET /auth/me
`{ user: { id, email, name } }`. Companies come from `GET /companies`.

## Companies and members

### GET /companies
Companies the caller belongs to, with the caller's role.

### POST /companies
Body `{ name, baseCurrency, useDefaultChart? }`. Creates the company, makes the caller `owner`, and (by default) loads a
default chart of accounts, expense categories and settings. `201`.

### GET /companies/:company
Company with settings: `baseCurrency`, `payablesAccountId`, `inputTaxAccountId`, `allowSelfApproval`, `isDemo`, and the
caller's `role`. `isDemo` is true only for the synthetic demo company.

### PATCH /companies/:company
Body (all optional) `{ name, payablesAccountId, inputTaxAccountId, allowSelfApproval }`. The base currency cannot be
changed. Requires `settings.write`. Audited.

### GET /companies/:company/members
Members with role and join date. Emails are visible to members only.

### POST /companies/:company/members
Body `{ email, role }`. The user must already have registered. Requires `members.manage`. Audited.

### PATCH /companies/:company/members/:userId
Body `{ role }`. The last owner cannot be demoted (`400`). Only an owner can grant or change `owner`.

### DELETE /companies/:company/members/:userId
Removes a member. The last owner cannot be removed. Only an owner can remove an owner. `204`.

## Chart of accounts

### GET /companies/:company/accounts
Query `type`, `active`, `q`, `limit`, `offset`. Each account: `id, code, name, type, normalBalance, reportGroup, parentId,
description, isActive`, plus `hasActivity` (has journal lines), `hasChildren` (a header account that groups others),
`totalDebit`, `totalCredit` and `balance` (natural sign, posted entries).

### POST /companies/:company/accounts
Body `{ code, name, type, reportGroup?, parentId?, description? }`. `type` is `asset`, `liability`, `equity`,
`revenue` or `expense`; `reportGroup` is `operating` (default), `cogs` or `other`. A parent must be of the same type and must
not already have journal lines; an account with children is a header and cannot be posted to. Duplicate codes return `409`.

### GET /companies/:company/accounts/:id
One account.

### PATCH /companies/:company/accounts/:id
Body (all optional) `{ code, name, reportGroup, parentId, description, isActive }`. The type never changes. The code cannot
change once the account has journal lines. An account with lines cannot become a header.

### DELETE /companies/:company/accounts/:id
Only an account with no journal lines and no children. Otherwise `409`: deactivate it instead.

## Accounting periods

### GET /companies/:company/periods
Monthly periods (created on first use) with `status`, `journalCount`, `draftCount`, who closed and when.

### POST /companies/:company/periods/:ym/close
`:ym` is `YYYY-MM`. Refused (`409`) while drafts are dated inside the period. Closing blocks posting and reversal into
the period. Requires `periods.close`. Audited.

### POST /companies/:company/periods/:ym/reopen
Body `{ reason }` (required). Owner only. Audited with the reason.

## Journal entries

A journal is `draft`, `posted` or `reversed`. Posted journals are immutable (also enforced by database triggers).

### GET /companies/:company/journals
Query `status`, `sourceType`, `accountId`, `from`, `to` (posting date), `q`, `limit`, `offset`. `sourceType` is `manual`,
`expense`, `expense_payment`, `reversal`, `opening` or `external`.

### POST /companies/:company/journals
Creates a **draft**. Body `{ transactionDate, description, reference?, sourceType?, sourceRef?, lines: [{ accountId,
debit?, credit?, description? }] }`. A draft may be unbalanced while it is edited. `sourceType: "external"` with a
`sourceRef` records an entry that originated in another system (see `ARCHITECTURE.md`, integration boundary); the pair is
unique per company so a retried delivery cannot post twice. `201`.

### GET /companies/:company/journals/:id
Journal with lines (`accountCode`, `accountName`, `debit`, `credit`), `totalDebit`, `totalCredit`, `status`, `number`,
`postingDate`, `reversesId`, `reversedById`, `reversalReason`, and the source link.

### PUT /companies/:company/journals/:id
Replaces a draft's header and lines. A non-draft returns `409 INVALID_STATE`.

### DELETE /companies/:company/journals/:id
Deletes a **draft** only. Posted journals can never be deleted; reverse them.

### POST /companies/:company/journals/:id/post
Body `{ postingDate? }`. Validates every line and the balance, assigns the next gapless number (`JE-000001`), and sets
`posted` inside one transaction. Errors: `422 UNBALANCED_JOURNAL`, `409 PERIOD_CLOSED`, `400` for an inactive or header
account or a zero-amount line.

### POST /companies/:company/journals/:id/reverse
Body `{ reason, postingDate? }`. Posts a mirror entry (debits and credits swapped) into an open period (default today,
never before the original's posting date) and marks the original `reversed`. A journal cannot be reversed twice and a
reversal cannot be reversed (`409`). Reversing an expense journal also reverses the expense (the payment must be reversed
first). `201 { original, reversal }`.

## Expenses

Lifecycle: `draft` → `submitted` → `approved` → `posted`, or `rejected` (returns to `draft`/`submitted`), and `posted` →
`reversed` through journal reversal. `paymentStatus` is `unpaid` or `paid`.

### GET /companies/:company/expenses
Query `status`, `paymentStatus`, `vendorId`, `categoryId`, `from`, `to` (expense date), `q`, `limit`, `offset`.

### POST /companies/:company/expenses
Body `{ categoryId, vendorId?, description, expenseDate, dueDate?, amount, taxAmount?, currency, paymentMethod?,
paidFromBankAccountId?, notes? }`. `paymentMethod` is `cash`, `bank_transfer` (default), `card` or `other`. `amount` is the gross total including tax. Gets the next number (`EXP-000001`).
Currency must equal the company currency. `201`.

### GET /companies/:company/expenses/:id
Expense with `events` (created, submitted, approved, rejected with reason, updated, posted, paid, payment_reversed,
reversed), `attachments`, and the posting journal id and number once posted.

### PATCH /companies/:company/expenses/:id
Only in `draft` or `rejected`.

### POST /companies/:company/expenses/:id/submit
`draft` or `rejected` to `submitted`.

### POST /companies/:company/expenses/:id/approve
`submitted` to `approved`. The creator or submitter cannot approve their own expense unless the company enables
`allowSelfApproval` (`403`, separation of duties). Requires `expenses.approve`.

### POST /companies/:company/expenses/:id/reject
Body `{ reason }` (required). The rejection stays in the event history.

### POST /companies/:company/expenses/:id/post
Body `{ postingDate? }`. Only `approved`. Creates and posts the balanced journal and links it: debit the category's
expense account (and input tax if configured), credit the selected bank ledger account when `paidFromBankAccountId` is
set, otherwise the payables account. A database unique index allows one posting journal per expense, so concurrent or
repeated posts create exactly one. `200 { expense, journal }`.

### POST /companies/:company/expenses/:id/pay
Body `{ bankAccountId, paymentDate? }`. Settles an unpaid posted expense: debit payables, credit bank. Not allowed twice.
`200 { expense, journal }`.

### POST /companies/:company/expenses/:id/attachments
Body `{ fileName, contentType, sizeBytes }`. **Metadata only**: the file bytes are not stored by this service. Allowed
types: `application/pdf`, `image/png`, `image/jpeg`. Maximum 10 MiB. An optional `sha256` of the file may be recorded. `201`.

### GET /companies/:company/expenses/:id/journal
The posting journal, or `404` if the expense is not posted.

### GET /companies/:company/expense-categories
Categories with their expense account.

### POST /companies/:company/expense-categories
Body `{ name, accountId }`. The account must be an active expense account.

### PATCH /companies/:company/expense-categories/:id
Rename, remap or deactivate.

## Vendors

### GET /companies/:company/vendors
Query `q`, `active`, `limit`, `offset`.

### POST /companies/:company/vendors
Body `{ code, name, email?, phone?, address?, taxId?, notes? }`. Duplicate codes return `409`.

### GET /companies/:company/vendors/:id
Vendor with `expenseCount`, `postedTotal`, `outstandingTotal` and recent expenses.

### PATCH /companies/:company/vendors/:id
Edit or deactivate. Inactive vendors cannot be used on new expenses.

## Banking

Bank statement rows are imported as data. **An import never creates journal entries.** Imported rows are append-only.
Only the last four digits of an account number are stored; no banking credentials are ever collected.

### GET /companies/:company/bank-accounts
Bank accounts with `accountMask` (for example `••••7890`), the ledger account and the current `bookBalance`.

### POST /companies/:company/bank-accounts
Body `{ name, bankName, accountNumber?, currency, openingBalance?, openingBalanceDate, ledgerAccountId,
openingEquityAccountId? }`. The ledger account must be an active asset account used by no other bank account. A non-zero
opening balance posts a visible opening journal (`sourceType: "opening"`) against equity. `201`.

### GET /companies/:company/bank-accounts/:id
One bank account.

### PATCH /companies/:company/bank-accounts/:id
Rename or deactivate.

### POST /companies/:company/imports/preview
Body `{ bankAccountId, fileName, content, dateFormat? }`. `content` is the CSV text; `dateFormat` is `iso`, `dmy` or
`mdy`. Header names are recognised case-insensitively (date, description, reference, debit, credit, amount). Returns
`{ totalRows, newRows, duplicateRows, errorRows, errors: [{ sourceRow, message }], rows }` (errors capped at 200 and rows at 500) and writes nothing.

### POST /companies/:company/imports
Same body. Imports the valid, non-duplicate rows and records the batch (file SHA-256, counts). Re-importing the same or
an overlapping statement adds only new rows. Identical rows inside one file are both kept (an occurrence index is part of
the fingerprint). Limits: `MAX_IMPORT_BYTES`, rows must be on or after the opening balance date. `201`.

### GET /companies/:company/imports
Query `bankAccountId`. Import batches, newest first.

### GET /companies/:company/bank-transactions
Query `bankAccountId`, `status` (`matched`, `unmatched`), `from`, `to`, `q`, `limit`, `offset`. Bank `debit` is money out
and `credit` is money in.

## Reconciliation

One bank transaction is matched to one journal line on the bank's ledger account, with exactly equal signed amounts.
Matches are never created automatically, and each side can have only one active match (partial unique indexes).

### GET /companies/:company/reconciliation/overview
Query `bankAccountId`, `asOf`. Returns `unmatchedBank`, `unmatchedBook`, `suggestions` (exact amount, date within three
days; `confidence` is `high` with a shared reference, otherwise `medium`; a description alone never suggests), `matches`,
`progress`, and `summary` (book balance, unmatched nets, `unexplainedDifference`, `balanced`).

### GET /companies/:company/reconciliation/matches
Query `bankAccountId`, `status`. Match history including unmatched ones with who, when and why.

### POST /companies/:company/reconciliation/matches
Body `{ bankTransactionId, journalLineId, method? }`. Rejects different amounts, lines on another account, draft lines,
opening-balance lines, and anything already matched. `201`. Audited.

### POST /companies/:company/reconciliation/matches/:id/unmatch
Body `{ reason }` (required). The row is kept as history. Audited.

### GET /companies/:company/reconciliation/sessions
Query `bankAccountId`.

### POST /companies/:company/reconciliation/sessions
Body `{ bankAccountId, statementDate, statementEndingBalance }`. Starts a reconciliation of a statement ending balance.

### GET /companies/:company/reconciliation/sessions/:id
Session with live `summary` while open, and the stored snapshot once completed.

### POST /companies/:company/reconciliation/sessions/:id/complete
Allowed only when the summary is balanced (`unexplainedDifference` and `importGap` are zero); otherwise `409` with the
numbers in `details`. Stores a snapshot. A completed session cannot be completed again.

## Reports

All reports use **posted and reversed** journals by `postingDate`. Drafts are never included. Every figure is computed on
the server.

### GET /companies/:company/reports/trial-balance
Query `to` (default today), `from`. Without `from` the basis is `cumulative` (every posting up to `to`). With `from` it is
`movement`. `{ rows: [{ accountId, code, name, type, debit, credit }], totalDebit, totalCredit, balanced }`. Accounts that
net to zero are omitted.

### GET /companies/:company/reports/profit-and-loss
Query `from`, `to`. Revenue, cost of goods sold, gross profit, operating expenses, operating income, other income, other
expenses, `netIncome`. Grouping comes from each expense account's `reportGroup` (`operating`, `cogs`, `other`).

### GET /companies/:company/reports/balance-sheet
Query `asOf`. Assets, liabilities, equity accounts, `netIncomeToDate` (result of revenue and expense accounts, because no
year-end closing entries are posted), totals, `balanced` and `difference`.

### GET /companies/:company/reports/general-ledger
Query `accountId?`, `from?`, `to?`. One section per account: `openingBalance`, lines with `debit`, `credit` and
`runningBalance`, `closingBalance`. Without `accountId`, every account with activity.

### GET /companies/:company/reports/overview
Dashboard figures: counts, expenses month to date and year to date, cash and bank total, payables outstanding,
reconciliation progress, a six-month revenue and expense trend, recent activity.

## Audit

### GET /companies/:company/audit
Query `entityType`, `entityId`, `action`, `actor`, `limit`, `before` (cursor). Append-only log of who did what and
when, with before and after summaries. It never contains passwords, tokens, or full bank account numbers.
