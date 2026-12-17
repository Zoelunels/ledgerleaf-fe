import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as S from "../../src/lib/api/schemas.ts";
import { csvCell, toCsv } from "../../src/lib/csv.ts";
import { formatMoney, fromUnits, isMoneyInput, isSignedMoney, isZero, sumUnits, toUnits } from "../../src/lib/money.ts";
import { can, PERMISSIONS } from "../../src/lib/permissions.ts";

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8"));

describe("money", () => {
  it("parses and prints exactly, never through floating point", () => {
    expect(toUnits("0.1") + toUnits("0.2")).toBe(toUnits("0.3"));
    expect(fromUnits(toUnits("12.5"))).toBe("12.5000");
    expect(fromUnits(toUnits("-0.0001"))).toBe("-0.0001");
    expect(fromUnits(toUnits("999999999999999.9999"))).toBe("999999999999999.9999");
  });
  it("validates input strictly", () => {
    for (const ok of ["0", "12", "12.5", "0.0001", "1234567.1234"]) expect(isMoneyInput(ok)).toBe(true);
    for (const bad of ["", "-1", "1e3", "1,000", "1.23456", ".5", "5.", "abc", "1 2", "Infinity", "NaN"])
      expect(isMoneyInput(bad)).toBe(false);
    expect(isSignedMoney("-12.5")).toBe(true);
    expect(isSignedMoney("--1")).toBe(false);
    expect(() => toUnits("1.23456")).toThrow();
  });
  it("sums decimal strings and treats invalid entries as zero", () => {
    expect(fromUnits(sumUnits(["0.1", "0.2", "0.3", "", "x"]))).toBe("0.6000");
    expect(isZero("0.0000")).toBe(true);
    expect(isZero("0.0001")).toBe(false);
  });
  it("formats with grouping and no rounding", () => {
    expect(formatMoney("500000.0000")).toBe("500,000.00");
    expect(formatMoney("1234.5678")).toBe("1,234.5678");
    expect(formatMoney("-1500.5000")).toBe("-1,500.50");
    expect(formatMoney("0.0000")).toBe("0.00");
    expect(formatMoney(null)).toBe("");
  });
});

describe("csv export", () => {
  it("quotes cells and neutralises spreadsheet formulas", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('a "quoted", cell')).toBe('"a ""quoted"", cell"');
    expect(csvCell('=HYPERLINK("http://x")')).toMatch(/^"?'=/);
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-1500.5000")).toBe("-1500.5000");
  });
  it("writes CRLF rows", () => {
    expect(
      toCsv([
        ["a", "b"],
        ["1", "2"],
      ]),
    ).toBe("a,b\r\n1,2\r\n");
  });
});

describe("permissions mirror the API matrix", () => {
  it("lets only the right roles do things", () => {
    expect(can("viewer", "journals.write")).toBe(false);
    expect(can("approver", "expenses.approve")).toBe(true);
    expect(can("approver", "journals.write")).toBe(false);
    expect(can("accountant", "periods.reopen")).toBe(false);
    expect(can("owner", "periods.reopen")).toBe(true);
    expect(can("admin", "members.manage")).toBe(true);
    expect(can("accountant", "members.manage")).toBe(false);
    expect(can(null, "audit.read")).toBe(false);
    for (const roles of Object.values(PERMISSIONS)) expect(roles).not.toContain("viewer");
  });
});

describe("API fixtures (real responses from the seeded backend) satisfy the schemas", () => {
  const cases: [string, { parse: (v: unknown) => unknown }][] = [
    ["login", S.AuthResponse],
    ["companies", S.CompanyList],
    ["company", S.CompanyDetail],
    ["members", S.MemberList],
    ["accounts", S.AccountList],
    ["periods", S.PeriodList],
    ["journals", S.JournalPage],
    ["journal-expense", S.Journal],
    ["journal-reversed", S.Journal],
    ["journal-draft", S.Journal],
    ["expenses", S.ExpensePage],
    ["expense-posted", S.ExpenseDetail],
    ["expense-rejected", S.ExpenseDetail],
    ["expense-categories", S.CategoryList],
    ["vendors", S.VendorList],
    ["vendor", S.VendorDetail],
    ["bank-accounts", S.BankAccountList],
    ["bank-transactions", S.BankTransactionPage],
    ["imports", S.ImportBatchList],
    ["import-preview", S.ImportPreview],
    ["reconciliation-overview", S.ReconOverview],
    ["reconciliation-matches", S.MatchList],
    ["reconciliation-sessions", S.ReconSessionList],
    ["trial-balance", S.TrialBalance],
    ["profit-and-loss", S.ProfitAndLoss],
    ["balance-sheet", S.BalanceSheet],
    ["general-ledger", S.GeneralLedger],
    ["overview", S.Overview],
    ["audit", S.AuditPage],
  ];
  it.each(cases)("%s", (name, schema) => {
    expect(() => schema.parse(fixture(name))).not.toThrow();
  });
  it("every fixture file is covered and carries no real token", () => {
    const covered = new Set(cases.map(([n]) => n).concat("me"));
    expect(
      readdirSync("tests/fixtures")
        .map((f) => f.replace(".json", ""))
        .filter((n) => !covered.has(n)),
    ).toEqual([]);
    expect(JSON.stringify(fixture("login"))).toContain("REDACTED-TOKEN");
  });
  it("money fields in fixtures are decimal strings, never JSON numbers", () => {
    const tb = fixture("trial-balance");
    expect(typeof tb.totalDebit).toBe("string");
    expect(tb.totalDebit).toMatch(/^\d+\.\d{4}$/);
    const bs = fixture("balance-sheet");
    expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity);
  });
});
