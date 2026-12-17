import { expect, type Page, test } from "@playwright/test";
import { API, apiGet, dialog, fillLine, nav, PASSWORD, RUN, register, signIn, token } from "./helpers.ts";

/**
 * One user journey through the real web app against the real API and PostgreSQL. Nothing is mocked. Each step builds on
 * the previous one, so the steps run in order in one worker. The amounts are small enough to check by hand:
 *
 *   opening bank balance (with equity offset)  Dr 1100 10,000,000 / Cr 3000 10,000,000
 *   sale                                        Dr 1100    500,000 / Cr 4000    500,000
 *   packaging expense, posted                   Dr 5950  1,200,000 / Cr 2000  1,200,000
 *   expense paid from the bank                  Dr 2000  1,200,000 / Cr 1100  1,200,000
 *   bank fee                                    Dr 5900     15,000 / Cr 1100     15,000
 *   => bank 9,285,000 · revenue 500,000 · expenses 1,215,000 · net income -715,000 · equity 10,000,000 - 715,000
 */
test.describe.configure({ mode: "serial" });

const owner = { name: "Olivia Owner", email: `owner-${RUN}@e2e.example.test` };
const approver = { name: "Adam Approver", email: `approver-${RUN}@e2e.example.test` };
const outsider = { name: "Ola Outsider", email: `outsider-${RUN}@e2e.example.test` };
const company = `E2E Trading ${RUN}`;

let page: Page;
let companyId = "";

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
});
test.afterAll(async () => page.context().close());

const money = (page: Page, testid: string) => page.getByTestId(testid);

test("1. a new user registers and is asked to set up a company", async () => {
  await register(page, owner.name, owner.email);
  await expect(page.getByRole("heading", { name: "Set up your first company" })).toBeVisible();
});

test("2. creates a company with the default chart of accounts", async () => {
  await page.getByLabel("Company name").fill(company);
  await page.getByRole("button", { name: "Create company" }).click();
  await expect(page.getByTestId("role")).toHaveText("Owner");
  await expect(page.getByTestId("demo-badge")).toHaveCount(0);
  for (const label of [
    "Overview",
    "Expenses",
    "Vendors",
    "Chart of Accounts",
    "Journal Entries",
    "General Ledger",
    "Banking",
    "Reconciliation",
    "Reports",
    "Audit Logs",
    "Settings",
  ]) {
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label })).toBeVisible();
  }
  await expect(page.getByTestId("kpi-cash")).toContainText("0.00");
  companyId = JSON.parse((await page.evaluate(() => localStorage.getItem("ledgerleaf.prefs"))) ?? "{}").companyId;
  expect(companyId).toMatch(/[0-9a-f-]{36}/);
});

test("3. adds an account to the chart and a category that uses it", async () => {
  await nav(page, "Chart of Accounts");
  await expect(page.locator('tr[data-code="1100"]')).toBeVisible();
  await page.getByRole("button", { name: "New account" }).first().click();
  await page.locator('#account-form input[name="code"]').fill("5950");
  await page.locator('#account-form input[name="name"]').fill("Packaging Expense");
  await page.locator('#account-form select[name="type"]').selectOption("expense");
  await dialog(page).getByRole("button", { name: "Save account" }).click();
  await expect(page.locator('tr[data-code="5950"]')).toContainText("Packaging Expense");

  await nav(page, "Settings");
  await page.locator('input[name="catName"]').fill("Packaging");
  await page.getByLabel("Expense account").selectOption({ label: "5950 · Packaging Expense" });
  await page.getByRole("button", { name: "Add", exact: true }).last().click();
  await expect(page.getByTestId("notice")).toHaveText("Category added.");
});

test("4. an unbalanced journal cannot be posted; a balanced one can", async () => {
  await nav(page, "Journal Entries");
  await page.getByRole("link", { name: "New journal entry" }).first().click();
  await page.getByLabel("Description").first().fill("Sale to a cash customer");
  await fillLine(page, 1, "1100 · Bank", "debit", "500000");
  await fillLine(page, 2, "4000 · Sales Revenue", "credit", "400000");
  await expect(page.getByTestId("balance-state")).toContainText("Out of balance by 100,000.00");
  await expect(page.getByRole("button", { name: "Save and post…" })).toBeDisabled();
  await page.getByLabel("Credit, line 2").fill("500000");
  await expect(page.getByTestId("balance-state")).toContainText("Balanced");
  await expect(page.getByTestId("total-debit")).toHaveText("500,000.00");
  await page.getByRole("button", { name: "Save and post…" }).click();
  await dialog(page).getByRole("button", { name: "Post entry" }).click();
  await expect(page).toHaveURL(/\/journals\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("journal-lines")).toContainText("Sales Revenue");
  await expect(page.getByText("Posted", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Reverse this entry" })).toBeVisible();
});

test("5. adds a bank account with an opening balance, which posts a visible opening journal", async () => {
  await nav(page, "Banking");
  await page.getByRole("button", { name: "Add bank account" }).first().click();
  await page.locator('#bank-form input[name="name"]').fill("Main account");
  await page.locator('#bank-form input[name="bankName"]').fill("Example Bank");
  await page.locator('#bank-form input[name="accountNumber"]').fill("1234567890");
  await page.getByLabel("Ledger account", { exact: true }).selectOption({ label: "1100 · Bank" });
  await page.locator('#bank-form input[name="opening"]').fill("10000000");
  await page.getByLabel("Equity account").selectOption({ label: "3000 · Owner's Equity" });
  await dialog(page).getByRole("button", { name: "Add bank account" }).click();
  const card = page.getByTestId("bank-card").first();
  await expect(card).toContainText("Main account");
  await expect(card).toContainText("7890"); // only the last four digits are kept
  await expect(card).not.toContainText("1234567890");
  await expect(card).toContainText("10,500,000.00"); // opening 10,000,000 + the 500,000 sale already in the ledger
});

test("6. creates a vendor and a draft expense, then submits it", async () => {
  await nav(page, "Vendors");
  await page.getByRole("button", { name: "New vendor" }).first().click();
  await page.locator('#vendor-form input[name="code"]').fill("V-PACK");
  await page.locator('#vendor-form input[name="name"]').fill("Toko Kemasan");
  await dialog(page).getByRole("button", { name: "Save vendor" }).click();
  await expect(page.getByTestId("vendors-table")).toContainText("Toko Kemasan");

  await nav(page, "Expenses");
  await page.getByRole("link", { name: "New expense" }).first().click();
  await page.locator('input[name="description"]').fill("Shipping boxes");
  await page.locator('select[name="category"]').selectOption({ label: "Packaging → 5950" });
  await page.locator('select[name="vendor"]').selectOption({ label: "Toko Kemasan" });
  await page.locator('input[name="amount"]').fill("1200000");
  await page.getByRole("button", { name: /Save/ }).first().click();
  await expect(page).toHaveURL(/\/expenses\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("EXP-");
  await expect(page.getByText("Journal entry").locator("..")).toContainText("Not posted");
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByTestId("expense-actions")).toContainText("Approve");
});

test("7. the owner cannot approve their own expense (separation of duties)", async () => {
  await expect(page.getByRole("button", { name: "Approve" })).toBeDisabled();
  await expect(page.getByTestId("expense-actions")).not.toContainText("Post to ledger");
});

test("8. a second person is added as Approver, signs in separately and approves", async ({ browser }) => {
  // The approver registers in their own browser context (their own session).
  const other = await (await browser.newContext()).newPage();
  await register(other, approver.name, approver.email);
  await other.context().close();

  await nav(page, "Settings");
  await page.locator('input[name="memberEmail"]').fill(approver.email);
  await page.locator('select[name="memberRole"]').selectOption("approver");
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.getByTestId("members-table")).toContainText(approver.name);

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await signIn(p2, approver.email);
  await expect(p2.getByTestId("role")).toHaveText("Approver");
  // An approver can approve but cannot create journals.
  await nav(p2, "Journal Entries");
  await expect(p2.getByRole("link", { name: "New journal entry" })).toHaveCount(0);
  await nav(p2, "Audit Logs");
  await expect(p2.getByText("Your role cannot view the audit log")).toBeVisible();
  await nav(p2, "Expenses");
  await p2.locator("tr", { hasText: "Shipping boxes" }).getByRole("link").click();
  await p2.getByRole("button", { name: "Approve" }).click();
  await expect(p2.getByTestId("expense-actions")).not.toContainText("Approve");
  await ctx2.close();
});

test("9. the owner posts the approved expense, which creates one linked balanced journal", async () => {
  await nav(page, "Expenses");
  await page.locator("tr", { hasText: "Shipping boxes" }).getByRole("link").click();
  await page.getByRole("button", { name: "Post to ledger" }).click();
  await dialog(page).getByRole("button", { name: "Post", exact: true }).click();
  const link = page.getByTestId("journal-link");
  await expect(link).toBeVisible();
  await expect(page.getByRole("button", { name: "Post to ledger" })).toHaveCount(0); // cannot be posted twice
  await link.click();
  const lines = page.getByTestId("journal-lines");
  await expect(lines).toContainText("5950");
  await expect(lines).toContainText("2000");
  await expect(lines).toContainText("1,200,000.00");
  await expect(page.getByText("Open the expense")).toBeVisible();
});

test("10. the general ledger shows the posting and its running balance", async () => {
  await nav(page, "General Ledger");
  await page.getByLabel("Account", { exact: true }).selectOption({ label: "5950 · Packaging Expense" });
  const section = page.locator('[data-testid="ledger-section"][data-code="5950"]');
  await expect(section).toBeVisible();
  await expect(section.getByTestId("closing")).toHaveText("1,200,000.00");
});

test("11. the expense is paid from the bank, clearing the payable", async () => {
  await nav(page, "Expenses");
  await page.locator("tr", { hasText: "Shipping boxes" }).getByRole("link").click();
  await page.getByRole("button", { name: "Record payment" }).click();
  await dialog(page).getByRole("button", { name: "Post payment" }).click();
  await expect(page.getByTestId("expense-actions")).not.toContainText("Record payment");
  await nav(page, "Overview");
  await expect(money(page, "kpi-payables")).toContainText("0.00");
  await nav(page, "Banking");
  await expect(page.getByTestId("bank-card").first()).toContainText("9,300,000.00");
});

const statement = [
  "date,description,reference,debit,credit",
  `${new Date().toISOString().slice(0, 10)},Customer transfer,INV-1,0,500000`,
  `${new Date().toISOString().slice(0, 10)},Toko Kemasan,PAY-7,1200000,0`,
  `${new Date().toISOString().slice(0, 10)},Monthly bank fee,FEE,15000,0`,
  "not-a-date,Broken row,X,1,0",
].join("\n");

test("12. imports a bank statement CSV: preview with an error summary, commit, then duplicates are skipped", async () => {
  await nav(page, "Banking");
  await page.getByRole("tab", { name: "Import statement" }).click();
  await page
    .getByTestId("import-file")
    .setInputFiles({ name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from(statement) });
  await page.getByTestId("import-preview").click();
  const summary = page.getByTestId("import-summary");
  await expect(summary).toContainText("4 rows");
  await expect(summary).toContainText("3 new");
  await expect(summary).toContainText("1 with errors");
  await expect(summary.getByRole("list", { name: "Row errors" })).toContainText("Row 5");
  await page.getByTestId("import-commit").click();
  await expect(page.getByTestId("import-notice")).toContainText("Imported 3 new rows");
  await expect(page.getByTestId("import-notice")).toContainText("No journal entries were created");

  // The same file again: nothing new.
  await page
    .getByTestId("import-file")
    .setInputFiles({ name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from(statement) });
  await page.getByTestId("import-preview").click();
  await expect(page.getByTestId("import-summary")).toContainText("0 new");
  await expect(page.getByTestId("import-summary")).toContainText("3 duplicate");
  await expect(page.getByTestId("import-commit")).toBeDisabled();
});

test("13. the bank fee has no journal yet; recording it makes the third match possible", async () => {
  await nav(page, "Journal Entries");
  await page.getByRole("link", { name: "New journal entry" }).first().click();
  await page.getByLabel("Description").first().fill("Monthly bank fee");
  await fillLine(page, 1, "5900 · Bank Charges", "debit", "15000");
  await fillLine(page, 2, "1100 · Bank", "credit", "15000");
  await page.getByRole("button", { name: "Save and post…" }).click();
  await dialog(page).getByRole("button", { name: "Post entry" }).click();
  await expect(page.getByTestId("journal-lines")).toContainText("Bank Charges");
  await expect(page.getByText("Posted", { exact: true }).first()).toBeVisible();
});

test("14. reconciles: each suggestion is confirmed by a person, one to one", async () => {
  await nav(page, "Reconciliation");
  await expect(page.getByTestId("unmatched-bank")).toHaveText("3");
  for (let remaining = 3; remaining > 0; remaining--) {
    // Nothing is matched until a person clicks. Confirm one suggestion at a time.
    await page.getByRole("button", { name: "Confirm match" }).first().click();
    await expect(page.getByTestId("unmatched-bank")).toHaveText(String(remaining - 1));
  }
  await expect(page.getByTestId("percent-matched")).toContainText("100");
  await expect(page.getByTestId("match-history")).toBeVisible();

  // Statement ending balance: 10,000,000 opening + 500,000 - 1,200,000 - 15,000.
  await page.getByRole("button", { name: "Start reconciliation" }).click();
  await dialog(page).locator('input[name="ending"]').fill("9285000");
  await dialog(page).getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByTestId("session-balanced")).toContainText("Balanced");
  await page.getByTestId("complete-session").click();
  await expect(page.getByTestId("sessions")).toContainText("Completed");
  await expect(dialog(page)).toContainText("Completed");
  await expect(page.getByTestId("complete-session")).toHaveCount(0); // cannot be completed twice
  await dialog(page).getByRole("button", { name: "Close", exact: true }).first().click();
});

test("15. the trial balance balances and the statements agree with the hand calculation", async () => {
  await nav(page, "Reports");
  await expect(page.getByTestId("tb-balanced")).toContainText("Debits equal credits");
  await expect(page.getByTestId("tb-total-debit")).toHaveText(await page.getByTestId("tb-total-credit").innerText());

  await page.getByRole("tab", { name: "Profit and loss" }).click();
  await expect(page.getByTestId("pl-net")).toHaveText("-715,000.00");

  await page.getByRole("tab", { name: "Balance sheet" }).click();
  await expect(page.getByTestId("bs-balanced")).toContainText("Assets equal liabilities plus equity");
  await expect(page.getByTestId("bs-total-le")).toHaveText("9,285,000.00");
  await expect(page.getByTestId("bs-equity")).toHaveText("9,285,000.00"); // 10,000,000 capital - 715,000 net loss
});

test("16. a posted journal is corrected only by a linked reversal, once", async () => {
  await nav(page, "Journal Entries");
  await page.getByRole("link", { name: /^JE-/ }).first().waitFor();
  const row = page.getByTestId("journals-table").locator("tr", { hasText: "Monthly bank fee" }).first();
  await row.getByRole("link").click();
  await page.getByRole("button", { name: "Reverse this entry" }).click();
  const confirm = dialog(page).getByRole("button", { name: "Post reversal" });
  await expect(confirm).toBeDisabled(); // a reason is required
  await dialog(page).locator('textarea[name="reason"]').fill("Fee was charged in error and refunded");
  await confirm.click();
  await expect(page.getByText("This entry reverses")).toBeVisible();
  await expect(page.getByText("This entry reverses")).toContainText("Fee was charged in error");
  await page.getByRole("link", { name: "the original" }).click();
  await expect(page.getByTestId("reversed-note")).toContainText("was reversed");
  await expect(page.getByRole("button", { name: "Reverse this entry" })).toHaveCount(0); // never twice

  await nav(page, "Reports");
  await page.getByRole("tab", { name: "Profit and loss" }).click();
  await expect(page.getByTestId("pl-net")).toHaveText("-700,000.00"); // the fee is cancelled out
});

test("17. the audit log records who did what, including the reversal", async () => {
  await nav(page, "Audit Logs");
  const table = page.getByTestId("audit-table");
  await expect(table).toContainText("Olivia Owner");
  await expect(table).toContainText(/journal reversed/i);
  await expect(table).toContainText(/expense approved/i);
  await expect(table).toContainText(/period|member|company/i);
  const dump = await page.content();
  expect(dump).not.toContain(PASSWORD);
  expect(dump).not.toContain("1234567890");
});

test("18. a user outside the company cannot see or reach any of its data", async ({ browser, request }) => {
  const ctx3 = await browser.newContext();
  const p3 = await ctx3.newPage();
  await register(p3, outsider.name, outsider.email);
  await expect(p3.getByRole("heading", { name: "Set up your first company" })).toBeVisible();
  await expect(p3.getByText(company)).toHaveCount(0);
  const jwt = await token(p3);
  expect(jwt).toBeTruthy();
  // Direct API access with a valid token of another user: the company does not exist for them.
  for (const path of [
    `/companies/${companyId}`,
    `/companies/${companyId}/journals`,
    `/companies/${companyId}/reports/trial-balance`,
    `/companies/${companyId}/audit`,
  ]) {
    const res = await apiGet(request, jwt, path);
    expect(res.status(), path).toBe(404);
  }
  // And without a token.
  const anon = await request.get(`${API}/api/v1/companies/${companyId}/journals`);
  expect(anon.status()).toBe(401);
  // The owner still can.
  const ok = await apiGet(request, await token(page), `/companies/${companyId}/reports/trial-balance`);
  expect(ok.status()).toBe(200);
  await ctx3.close();
});
