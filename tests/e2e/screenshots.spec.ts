import { expect, test } from "@playwright/test";
import { fillLine, nav, signIn } from "./helpers.ts";

/**
 * Documentation screenshots of the SYNTHETIC demo company (seeded by `bun run seed` in ledgerleaf-be). Skipped unless
 * E2E_SCREENSHOTS names an output folder. The demo company is labelled "(synthetic data)" and every page shows the
 * "Demo data" badge, so nothing here can be mistaken for real finance data.
 */
const out = process.env.E2E_SCREENSHOTS;
const password = process.env.E2E_DEMO_PASSWORD ?? "ledgerleaf-demo-1";

test.skip(!out, "set E2E_SCREENSHOTS to capture documentation screenshots");

test("capture the demo company", async ({ page }) => {
  test.setTimeout(240_000);
  const shot = async (name: string, fullPage = false) => {
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${out}/${name}.png`, fullPage });
  };
  await signIn(page, "demo@ledgerleaf.local", password);
  await expect(page.getByTestId("demo-badge")).toBeVisible();
  await expect(page.getByTestId("kpi-cash")).toContainText("115,660,000.00");
  await shot("01-overview", true);

  await nav(page, "Expenses");
  await expect(page.getByTestId("expenses-table")).toBeVisible();
  await shot("02-expenses");
  await page.locator('[data-testid="expenses-table"] tbody tr').first().getByRole("link").click();
  await expect(page.getByTestId("expense-history")).toBeVisible();
  await shot("03-expense-detail");

  await nav(page, "Chart of Accounts");
  await expect(page.locator('tr[data-code="1100"]')).toBeVisible();
  await shot("04-chart-of-accounts", true);

  await nav(page, "Journal Entries");
  await expect(page.getByTestId("journals-table")).toBeVisible();
  await shot("05-journal-entries");
  await page.getByRole("link", { name: "New journal entry" }).first().click();
  await page.getByLabel("Description").first().fill("Example: office supplies paid in cash");
  await fillLine(page, 1, "5000 · Office Supplies Expense", "debit", "250000");
  await fillLine(page, 2, "1000 · Cash", "credit", "200000");
  await expect(page.getByTestId("balance-state")).toContainText("Out of balance");
  await shot("06-journal-editor-unbalanced");
  await page.getByLabel("Credit, line 2").fill("250000");
  await expect(page.getByTestId("balance-state")).toContainText("Balanced");
  await shot("07-journal-editor-balanced");

  await nav(page, "General Ledger");
  await expect(page.getByTestId("ledger-section").first()).toBeVisible();
  await shot("08-general-ledger");

  await nav(page, "Banking");
  await expect(page.getByTestId("bank-card").first()).toBeVisible();
  await shot("09-banking");

  await nav(page, "Reconciliation");
  await expect(page.getByTestId("percent-matched")).toBeVisible();
  await shot("10-reconciliation", true);

  await nav(page, "Reports");
  await expect(page.getByTestId("tb-balanced")).toBeVisible();
  await shot("11-trial-balance", true);
  await page.getByRole("tab", { name: "Profit and loss" }).click();
  await expect(page.getByTestId("pl-net")).toBeVisible();
  await shot("12-profit-and-loss", true);
  await page.getByRole("tab", { name: "Balance sheet" }).click();
  await expect(page.getByTestId("bs-balanced")).toBeVisible();
  await shot("13-balance-sheet", true);

  await nav(page, "Audit Logs");
  await expect(page.getByTestId("audit-table")).toBeVisible();
  await shot("14-audit-log");

  await nav(page, "Settings");
  await expect(page.getByTestId("members-table")).toBeVisible();
  await shot("15-settings", true);
});
