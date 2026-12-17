import { flushSync, mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../src/lib/api/client.ts";
import { api } from "../../src/lib/api/index.ts";
import * as S from "../../src/lib/api/schemas.ts";
import JournalEditor from "../../src/lib/components/JournalEditor.svelte";
import { ctx } from "../../src/lib/context.svelte.ts";
import AuditPage from "../../src/routes/audit/+page.svelte";
import JournalsPage from "../../src/routes/journals/+page.svelte";
import OverviewPage from "../../src/routes/overview/+page.svelte";
import ReconciliationPage from "../../src/routes/reconciliation/+page.svelte";
import ReportsPage from "../../src/routes/reports/+page.svelte";
import accounts from "../fixtures/accounts.json";
import audit from "../fixtures/audit.json";
import balanceSheet from "../fixtures/balance-sheet.json";
import bankAccounts from "../fixtures/bank-accounts.json";
import companies from "../fixtures/companies.json";
import journals from "../fixtures/journals.json";
import overview from "../fixtures/overview.json";
import reconMatches from "../fixtures/reconciliation-matches.json";
import reconOverview from "../fixtures/reconciliation-overview.json";
import reconSessions from "../fixtures/reconciliation-sessions.json";
import trialBalance from "../fixtures/trial-balance.json";

// Fixtures are responses captured from the real API with the synthetic demo seed.
const nav = vi.hoisted(() => ({ goto: vi.fn(), beforeNavigate: vi.fn() }));
vi.mock("$app/navigation", () => nav);
vi.mock("$app/state", () => ({ page: { params: {}, url: new URL("http://app.test/") } }));

let mounted: ReturnType<typeof mount>[] = [];
function render(component: any, props: Record<string, unknown> = {}) {
  const target = document.createElement("div");
  document.body.append(target);
  mounted.push(mount(component, { target, props }));
  flushSync();
  return target;
}
async function settle() {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await tick();
  }
  flushSync();
}
const text = (el: Element) => el.textContent?.replace(/\s+/g, " ") ?? "";
const button = (el: Element, label: string | RegExp) =>
  [...el.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? text(b).trim() === label : label.test(text(b)),
  ) as HTMLButtonElement;
function type(el: Element, value: string) {
  (el as HTMLInputElement).value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  flushSync();
}
const byLabel = (el: Element, label: string) => el.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
const id = (code: string) => S.AccountList.parse(accounts).items.find((a) => a.code === code)!.id;

function asRole(role: S.Role) {
  const list = S.CompanyList.parse(companies).items.map((c) => ({ ...c, role }));
  ctx.companies = list;
  ctx.company = list[0]!;
  ctx.loaded = true;
}

beforeEach(() => asRole("owner"));
afterEach(() => {
  for (const m of mounted) void unmount(m);
  mounted = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("journal editor", () => {
  const acc = () => S.AccountList.parse(accounts).items;
  function fill(el: HTMLElement, line: number, accountCode: string, debit: string, credit: string) {
    const row = el.querySelectorAll('[data-testid="journal-line"]')[line - 1]!;
    const select = row.querySelector("select") as HTMLSelectElement;
    const option = [...select.options].find((o) => o.value === id(accountCode))!;
    option.selected = true;
    select.querySelector = ((q: string) =>
      q === ":checked" ? option : Element.prototype.querySelector.call(select, q)) as typeof select.querySelector;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    type(byLabel(el, `Debit, line ${line}`), debit);
    type(byLabel(el, `Credit, line ${line}`), credit);
  }

  it("shows the live balance with exact decimals", () => {
    const el = render(JournalEditor, { accounts: acc(), onsaved: vi.fn() });
    const state = () => text(el.querySelector('[data-testid="balance-state"]')!);
    fill(el, 1, "5100", "0.1", "");
    fill(el, 2, "1100", "", "0.2");
    expect(state()).toContain("Out of balance by 0.10");
    expect(state()).toContain("credits exceed debits");
    type(byLabel(el, "Debit, line 1"), "0.2");
    expect(state()).toContain("Balanced");
    expect(text(el.querySelector('[data-testid="total-debit"]')!)).toBe("0.20");
    expect(text(el.querySelector('[data-testid="total-credit"]')!)).toBe("0.20");
  });

  it("handles a sum that floating point gets wrong", () => {
    const el = render(JournalEditor, { accounts: acc(), onsaved: vi.fn() });
    button(el, "Add line").click();
    flushSync();
    fill(el, 1, "5100", "0.1", "");
    fill(el, 2, "5200", "0.2", "");
    fill(el, 3, "1100", "", "0.3");
    // 0.1 + 0.2 === 0.30000000000000004 in JavaScript numbers.
    expect(text(el.querySelector('[data-testid="balance-state"]')!)).toContain("Balanced");
  });

  it("does not offer to post an unbalanced entry", () => {
    const el = render(JournalEditor, { accounts: acc(), onsaved: vi.fn() });
    fill(el, 1, "5100", "100", "");
    fill(el, 2, "1100", "", "90");
    expect((button(el, /Save and post/) as HTMLButtonElement).disabled).toBe(true);
  });

  it("saves a balanced draft through the API with decimal strings", async () => {
    const create = vi
      .spyOn(api.journals, "create")
      .mockResolvedValue(
        S.Journal.parse(JSON.parse(JSON.stringify(journals.items[0] ? { ...journals.items[0], lines: [] } : {}))),
      );
    const onsaved = vi.fn();
    const el = render(JournalEditor, { accounts: acc(), onsaved });
    type(el.querySelector('input[name="description"]')!, "Test entry");
    fill(el, 1, "5100", "1500.5", "");
    fill(el, 2, "1100", "", "1500.5");
    button(el, /Save draft/).click();
    await settle();
    expect(create).toHaveBeenCalledTimes(1);
    const body = create.mock.calls[0]![1] as { lines: { debit: string; credit: string }[] };
    expect(body.lines.map((l) => [l.debit, l.credit])).toEqual([
      ["1500.5", "0"],
      ["0", "1500.5"],
    ]);
    expect(body.lines.every((l) => typeof l.debit === "string")).toBe(true);
  });
});

describe("overview", () => {
  beforeEach(() => {
    vi.spyOn(api.reports, "overview").mockResolvedValue(S.Overview.parse(overview));
  });
  it("shows server figures and labels the demo company", async () => {
    const el = render(OverviewPage);
    expect(el.querySelector('[data-testid="loading"]')).not.toBeNull();
    await settle();
    expect(text(el.querySelector('[data-testid="kpi-cash"]')!)).toContain("115,660,000.00");
    expect(text(el.querySelector('[data-testid="kpi-payables"]')!)).toContain("3,700,000.00");
  });
  it("shows a retryable error", async () => {
    vi.mocked(api.reports.overview).mockRejectedValueOnce(
      new ApiError(500, "INTERNAL", "Something broke", undefined, "req-9"),
    );
    const el = render(OverviewPage);
    await settle();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Something broke");
    expect(text(el)).toContain("req-9");
    button(el, "Retry").click();
    await settle();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(text(el.querySelector('[data-testid="kpi-cash"]')!)).toContain("115,660,000.00");
  });
});

describe("journal list", () => {
  it("lists entries and offers New only to roles that can write", async () => {
    vi.spyOn(api.journals, "list").mockResolvedValue(S.JournalPage.parse(journals));
    let el = render(JournalsPage);
    await settle();
    expect(el.querySelectorAll('[data-testid="journals-table"] tbody tr').length).toBe(journals.items.length);
    expect(text(el)).toContain("New journal entry");
    asRole("viewer");
    el = render(JournalsPage);
    await settle();
    expect(text(el)).not.toContain("New journal entry");
  });
  it("shows an empty state", async () => {
    vi.spyOn(api.journals, "list").mockResolvedValue({ items: [], limit: 25, offset: 0 });
    const el = render(JournalsPage);
    await settle();
    expect(text(el.querySelector('[data-testid="empty-state"]')!)).toContain("No journal entries yet");
  });
});

describe("reports", () => {
  it("shows a balanced trial balance and a balanced balance sheet", async () => {
    vi.spyOn(api.reports, "trialBalance").mockResolvedValue(S.TrialBalance.parse(trialBalance));
    vi.spyOn(api.reports, "balanceSheet").mockResolvedValue(S.BalanceSheet.parse(balanceSheet));
    const el = render(ReportsPage);
    await settle();
    expect(text(el.querySelector('[data-testid="tb-balanced"]')!)).toContain("Debits equal credits");
    expect(text(el.querySelector('[data-testid="tb-total-debit"]')!)).toBe(
      text(el.querySelector('[data-testid="tb-total-credit"]')!),
    );
    (el.querySelectorAll('[role="tab"]')[2] as HTMLButtonElement).click();
    await settle();
    expect(text(el.querySelector('[data-testid="bs-balanced"]')!)).toContain("Assets equal liabilities plus equity");
    expect(text(el)).toContain("cash flow statement is not provided");
  });
  it("says so loudly if the server ever reports an unbalanced balance sheet", async () => {
    vi.spyOn(api.reports, "trialBalance").mockResolvedValue(S.TrialBalance.parse(trialBalance));
    vi.spyOn(api.reports, "balanceSheet").mockResolvedValue(
      S.BalanceSheet.parse({ ...balanceSheet, balanced: false, difference: "5.0000" }),
    );
    const el = render(ReportsPage);
    await settle();
    (el.querySelectorAll('[role="tab"]')[2] as HTMLButtonElement).click();
    await settle();
    expect(text(el.querySelector('[data-testid="bs-balanced"]')!)).toContain("Out of balance by 5.0000");
  });
});

describe("reconciliation", () => {
  beforeEach(() => {
    vi.spyOn(api.banking, "accounts").mockResolvedValue(S.BankAccountList.parse(bankAccounts));
    vi.spyOn(api.reconciliation, "overview").mockResolvedValue(S.ReconOverview.parse(reconOverview));
    vi.spyOn(api.reconciliation, "matches").mockResolvedValue(S.MatchList.parse(reconMatches));
    vi.spyOn(api.reconciliation, "sessions").mockResolvedValue(S.ReconSessionList.parse(reconSessions));
  });
  it("shows progress and never auto-matches", async () => {
    const match = vi.spyOn(api.reconciliation, "match");
    const el = render(ReconciliationPage);
    await settle();
    expect(text(el.querySelector('[data-testid="percent-matched"]')!)).toContain("%");
    expect(match).not.toHaveBeenCalled();
  });
  it("blocks matching a pair whose amounts differ", async () => {
    const o = S.ReconOverview.parse(reconOverview);
    expect(o.unmatchedBank.length).toBeGreaterThan(0);
    expect(o.unmatchedBook.length).toBeGreaterThan(0);
    const bank = o.unmatchedBank[0]!;
    const book = { ...o.unmatchedBook[0]!, amount: "1.0000" };
    vi.mocked(api.reconciliation.overview).mockResolvedValue({
      ...o,
      unmatchedBook: [book, ...o.unmatchedBook.slice(1)],
    });
    const match = vi.spyOn(api.reconciliation, "match");
    const el = render(ReconciliationPage);
    await settle();
    const pick = (name: string, value: string) => {
      const r = el.querySelector(`input[name="${name}"][value="${value}"]`) as HTMLInputElement;
      r.checked = true;
      r.dispatchEvent(new Event("change", { bubbles: true }));
      flushSync();
    };
    pick("bank-row", bank.id);
    pick("book-line", book.lineId);
    await settle();
    const go = el.querySelector('[data-testid="match-selected"]') as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    expect(text(el)).toContain("Only exactly equal amounts can be matched");
    go.click();
    await settle();
    expect(match).not.toHaveBeenCalled();
  });
  it("hides matching controls from a viewer", async () => {
    asRole("viewer");
    const el = render(ReconciliationPage);
    await settle();
    expect(el.querySelector('[data-testid="match-selected"]')).toBeNull();
    expect(text(el)).not.toContain("Confirm match");
  });
});

describe("audit log", () => {
  it("renders entries for an accountant", async () => {
    asRole("accountant");
    vi.spyOn(api.audit, "list").mockResolvedValue(S.AuditPage.parse(audit));
    const el = render(AuditPage);
    await settle();
    expect(el.querySelectorAll('[data-testid="audit-table"] tbody tr').length).toBe(audit.items.length);
  });
  it("does not even call the API for a role without permission", async () => {
    asRole("viewer");
    const list = vi.spyOn(api.audit, "list");
    const el = render(AuditPage);
    await settle();
    expect(list).not.toHaveBeenCalled();
    expect(text(el)).toContain("Your role cannot view the audit log");
  });
});
