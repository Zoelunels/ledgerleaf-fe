import { type APIRequestContext, expect, type Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:8080";
/** Unique per run so the suite can be re-run against the same database. */
export const RUN = Date.now().toString(36);
/** Random per run: the users exist only in the disposable test database. */
export const PASSWORD = `Pw1-${crypto.randomUUID()}`;

export const dialog = (page: Page) => page.locator("dialog[open]");

export async function register(page: Page, name: string, email: string) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/overview/);
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/);
}

export async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(sessionStorage.getItem("ledgerleaf.session") ?? "{}").token as string);
}

export async function apiGet(request: APIRequestContext, jwt: string, path: string) {
  return request.get(`${API}/api/v1${path}`, { headers: { authorization: `Bearer ${jwt}` } });
}

/** Navigates through the sidebar (as a user would), not by typing the URL. */
export async function nav(page: Page, label: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label }).click();
}

export async function fillLine(page: Page, line: number, account: string, side: "debit" | "credit", amount: string) {
  await page.getByLabel(`Account, line ${line}`).selectOption({ label: account });
  await page.getByLabel(`${side === "debit" ? "Debit" : "Credit"}, line ${line}`).fill(amount);
}
