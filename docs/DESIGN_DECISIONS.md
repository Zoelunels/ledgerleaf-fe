# Design decisions

## Every number comes from the server
Totals, balances, report lines, progress percentages and the "balanced" flags are computed by the API from posted journal
entries. The app displays them. The only arithmetic in the browser is the journal editor's live total, which exists to
give feedback while typing; the API re-validates the entry when it is saved and again when it is posted, and the database
refuses an unbalanced posted entry as a last line of defence.

## Money as strings, BigInt for the editor
JavaScript numbers cannot represent most decimal amounts. The contract uses strings, and the app keeps them as strings.
The editor scales to integers (x 10 000) with `BigInt` so sums are exact. Tests cover `0.1 + 0.2` and 15-digit amounts.

## SPA with a static build
The app is behind a login and has nothing to index, so server rendering adds complexity without benefit. A static build
can be served by any file server, runs unprivileged in Docker, and cannot hold server secrets by construction. Everything
in `.env` is compiled into a public bundle; the only setting is the API URL.

## Token in sessionStorage
The JWT is kept in `sessionStorage`: scoped to the tab and gone when it closes. The alternative is an HttpOnly cookie, which
cannot be read by script but needs CSRF protection and same-site hosting of the API and app. For a portfolio app run on
localhost, sessionStorage keeps the API stateless and simple. The cost is that XSS could read the token. Mitigations: a
strict CSP (no third-party scripts, hashed inline script), Svelte's escaping, and no `{@html}` anywhere. Production use
would deserve the cookie design.

## Permissions are advisory in the UI
Controls are hidden or disabled by role, with an explanation where a disabled button would be confusing (for example
"you created this expense, so another person must approve it"). Nothing relies on this: the API enforces every rule.

## Posted is permanent
A posted journal has no Edit button and no Delete. The only action is "Reverse this entry", which asks for a reason and a
posting date, and creates a linked entry. A reversed entry shows a banner linking to its reversal, and the reversal links
back. Reversing twice is not offered, and the API refuses it too.

## Reconciliation never matches by itself
Suggestions are shown with their confidence and the reasons, and each one needs a click. A manual pair whose amounts
differ cannot be submitted (the API would refuse it as well). Unmatching needs a reason and keeps the old match in the
history. Completing a statement reconciliation is allowed only when the books and the statement agree except for listed
unmatched items.

## Imports preview first
A CSV is read in the browser, sent as text for a dry-run preview (new, duplicate and error rows, with row numbers), and only
then committed. A file over 2 MB is refused before upload. The server stores parsed rows and a checksum, not the file.

## Honest limits in the UI
The balance sheet states that "net income to date" stands in for a year-end closing entry. The Reports page says that a
cash flow statement is not provided. The demo company is labelled on every page. Expense attachments say that only
metadata is recorded.

## Response validation
Every response is parsed with zod. The schemas are deliberately loose about extra fields (the API may add some) and strict
about the fields the screens use. Fixtures in `tests/fixtures` are real responses, so a schema that drifts from the API
fails a unit test rather than a user.

## No chart library
The one chart (revenue and expenses by month) is hand-written SVG with a table alternative, to keep the bundle small and to
make it keyboard and screen-reader friendly.
