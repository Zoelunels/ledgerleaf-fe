import { goto } from "$app/navigation";
import { session } from "../session.svelte";
import { createClient } from "./client";
import * as S from "./schemas";

const http = createClient({
  getToken: () => session.token,
  onUnauthenticated: () => {
    if (session.token) {
      session.clear();
      void goto("/login?expired=1");
    }
  },
});

const enc = encodeURIComponent;
const co = (c: string) => `/companies/${enc(c)}`;

function qs(q: Record<string, string | number | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** One Idempotency-Key per duplicate-sensitive call; the API stores it with the result, so a replayed request cannot post twice. */
const idem = () => ({ "Idempotency-Key": crypto.randomUUID() });

/** Every API call the web app makes. Paths mirror docs/API_CONTRACT.md (checked by a unit test). */
export const api = {
  auth: {
    register: (b: { email: string; password: string; name: string }) => http.post("/auth/register", b, S.AuthResponse),
    login: (b: { email: string; password: string }) => http.post("/auth/login", b, S.AuthResponse),
    me: () => http.get("/auth/me"),
  },
  companies: {
    list: () => http.get("/companies", S.CompanyList),
    create: (b: { name: string; baseCurrency: string; useDefaultChart: boolean }) => http.post("/companies", b),
    get: (c: string) => http.get(co(c), S.CompanyDetail),
    update: (
      c: string,
      b: {
        name?: string;
        payablesAccountId?: string | null;
        inputTaxAccountId?: string | null;
        allowSelfApproval?: boolean;
      },
    ) => http.patch(co(c), b),
    members: (c: string) => http.get(`${co(c)}/members`, S.MemberList),
    addMember: (c: string, b: { email: string; role: S.Role }) => http.post(`${co(c)}/members`, b),
    setRole: (c: string, userId: string, role: S.Role) => http.patch(`${co(c)}/members/${enc(userId)}`, { role }),
    removeMember: (c: string, userId: string) => http.del(`${co(c)}/members/${enc(userId)}`),
  },
  accounts: {
    list: (c: string, q: { type?: string; active?: string; q?: string } = {}) =>
      http.get(`${co(c)}/accounts${qs({ ...q, limit: 200 })}`, S.AccountList),
    create: (
      c: string,
      b: {
        code: string;
        name: string;
        type: S.AccountType;
        reportGroup?: string;
        parentId?: string | null;
        description?: string;
      },
    ) => http.post(`${co(c)}/accounts`, b),
    get: (c: string, id: string) => http.get(`${co(c)}/accounts/${enc(id)}`, S.Account),
    update: (
      c: string,
      id: string,
      b: {
        code?: string;
        name?: string;
        reportGroup?: string;
        parentId?: string | null;
        description?: string;
        isActive?: boolean;
      },
    ) => http.patch(`${co(c)}/accounts/${enc(id)}`, b),
    remove: (c: string, id: string) => http.del(`${co(c)}/accounts/${enc(id)}`),
  },
  periods: {
    list: (c: string) => http.get(`${co(c)}/periods`, S.PeriodList),
    close: (c: string, ym: string, reason?: string) =>
      http.post(`${co(c)}/periods/${enc(ym)}/close`, reason ? { reason } : {}),
    reopen: (c: string, ym: string, reason: string) => http.post(`${co(c)}/periods/${enc(ym)}/reopen`, { reason }),
  },
  journals: {
    list: (
      c: string,
      q: {
        status?: string;
        sourceType?: string;
        accountId?: string;
        from?: string;
        to?: string;
        q?: string;
        limit?: number;
        offset?: number;
      },
    ) => http.get(`${co(c)}/journals${qs(q)}`, S.JournalPage),
    get: (c: string, id: string) => http.get(`${co(c)}/journals/${enc(id)}`, S.Journal),
    create: (c: string, b: JournalInput) => http.post(`${co(c)}/journals`, b, S.Journal),
    replace: (c: string, id: string, b: JournalInput) => http.put(`${co(c)}/journals/${enc(id)}`, b, S.Journal),
    remove: (c: string, id: string) => http.del(`${co(c)}/journals/${enc(id)}`),
    post: (c: string, id: string, postingDate?: string) =>
      http.post(`${co(c)}/journals/${enc(id)}/post`, postingDate ? { postingDate } : {}, S.Journal, idem()),
    reverse: (c: string, id: string, b: { reason: string; postingDate?: string }) =>
      http.post(`${co(c)}/journals/${enc(id)}/reverse`, b, S.ReverseResult, idem()),
  },
  expenses: {
    list: (
      c: string,
      q: {
        status?: string;
        paymentStatus?: string;
        vendorId?: string;
        categoryId?: string;
        from?: string;
        to?: string;
        q?: string;
        limit?: number;
        offset?: number;
      },
    ) => http.get(`${co(c)}/expenses${qs(q)}`, S.ExpensePage),
    get: (c: string, id: string) => http.get(`${co(c)}/expenses/${enc(id)}`, S.ExpenseDetail),
    create: (c: string, b: ExpenseInput) => http.post(`${co(c)}/expenses`, b, S.ExpenseDetail),
    update: (c: string, id: string, b: Partial<ExpenseInput>) =>
      http.patch(`${co(c)}/expenses/${enc(id)}`, b, S.ExpenseDetail),
    submit: (c: string, id: string) => http.post(`${co(c)}/expenses/${enc(id)}/submit`, {}, S.ExpenseDetail),
    approve: (c: string, id: string, note?: string) =>
      http.post(`${co(c)}/expenses/${enc(id)}/approve`, note ? { note } : {}, S.ExpenseDetail),
    reject: (c: string, id: string, reason: string) =>
      http.post(`${co(c)}/expenses/${enc(id)}/reject`, { reason }, S.ExpenseDetail),
    post: (c: string, id: string, postingDate?: string) =>
      http.post(`${co(c)}/expenses/${enc(id)}/post`, postingDate ? { postingDate } : {}, S.ExpenseResult, idem()),
    pay: (c: string, id: string, b: { bankAccountId: string; paymentDate?: string }) =>
      http.post(`${co(c)}/expenses/${enc(id)}/pay`, b, S.ExpenseResult, idem()),
    addAttachment: (c: string, id: string, b: { fileName: string; contentType: string; sizeBytes: number }) =>
      http.post(`${co(c)}/expenses/${enc(id)}/attachments`, b),
    journal: (c: string, id: string) => http.get(`${co(c)}/expenses/${enc(id)}/journal`, S.Journal),
    categories: (c: string) => http.get(`${co(c)}/expense-categories`, S.CategoryList),
    createCategory: (c: string, b: { name: string; accountId: string }) => http.post(`${co(c)}/expense-categories`, b),
    updateCategory: (c: string, id: string, b: { name?: string; accountId?: string; isActive?: boolean }) =>
      http.patch(`${co(c)}/expense-categories/${enc(id)}`, b),
  },
  vendors: {
    list: (c: string, q: { q?: string; active?: string } = {}) =>
      http.get(`${co(c)}/vendors${qs({ ...q, limit: 200 })}`, S.VendorList),
    get: (c: string, id: string) => http.get(`${co(c)}/vendors/${enc(id)}`, S.VendorDetail),
    create: (c: string, b: VendorInput) => http.post(`${co(c)}/vendors`, b),
    update: (c: string, id: string, b: Partial<VendorInput> & { isActive?: boolean }) =>
      http.patch(`${co(c)}/vendors/${enc(id)}`, b),
  },
  banking: {
    accounts: (c: string) => http.get(`${co(c)}/bank-accounts`, S.BankAccountList),
    createAccount: (
      c: string,
      b: {
        name: string;
        bankName: string;
        accountNumber?: string;
        currency: string;
        openingBalance: string;
        openingBalanceDate: string;
        ledgerAccountId: string;
        openingEquityAccountId?: string | null;
      },
    ) => http.post(`${co(c)}/bank-accounts`, b, S.BankAccount),
    getAccount: (c: string, id: string) => http.get(`${co(c)}/bank-accounts/${enc(id)}`, S.BankAccount),
    updateAccount: (c: string, id: string, b: { name?: string; bankName?: string; isActive?: boolean }) =>
      http.patch(`${co(c)}/bank-accounts/${enc(id)}`, b),
    previewImport: (c: string, b: ImportInput) => http.post(`${co(c)}/imports/preview`, b, S.ImportPreview),
    commitImport: (c: string, b: ImportInput) => http.post(`${co(c)}/imports`, b, S.ImportResult, idem()),
    imports: (c: string, bankAccountId: string) =>
      http.get(`${co(c)}/imports${qs({ bankAccountId })}`, S.ImportBatchList),
    transactions: (
      c: string,
      q: {
        bankAccountId: string;
        status?: string;
        from?: string;
        to?: string;
        q?: string;
        limit?: number;
        offset?: number;
      },
    ) => http.get(`${co(c)}/bank-transactions${qs(q)}`, S.BankTransactionPage),
  },
  reconciliation: {
    overview: (c: string, bankAccountId: string, asOf?: string) =>
      http.get(`${co(c)}/reconciliation/overview${qs({ bankAccountId, asOf })}`, S.ReconOverview),
    matches: (c: string, bankAccountId: string) =>
      http.get(`${co(c)}/reconciliation/matches${qs({ bankAccountId })}`, S.MatchList),
    match: (c: string, b: { bankTransactionId: string; journalLineId: string; method: "manual" | "suggested" }) =>
      http.post(`${co(c)}/reconciliation/matches`, b, undefined, idem()),
    unmatch: (c: string, id: string, reason: string) =>
      http.post(`${co(c)}/reconciliation/matches/${enc(id)}/unmatch`, { reason }, undefined, idem()),
    sessions: (c: string, bankAccountId: string) =>
      http.get(`${co(c)}/reconciliation/sessions${qs({ bankAccountId })}`, S.ReconSessionList),
    createSession: (c: string, b: { bankAccountId: string; statementDate: string; statementEndingBalance: string }) =>
      http.post(`${co(c)}/reconciliation/sessions`, b, S.ReconSession),
    session: (c: string, id: string) => http.get(`${co(c)}/reconciliation/sessions/${enc(id)}`, S.ReconSessionDetail),
    completeSession: (c: string, id: string) => http.post(`${co(c)}/reconciliation/sessions/${enc(id)}/complete`, {}),
  },
  reports: {
    trialBalance: (c: string, q: { to: string; from?: string }) =>
      http.get(`${co(c)}/reports/trial-balance${qs(q)}`, S.TrialBalance),
    profitAndLoss: (c: string, q: { from: string; to: string }) =>
      http.get(`${co(c)}/reports/profit-and-loss${qs(q)}`, S.ProfitAndLoss),
    balanceSheet: (c: string, asOf: string) =>
      http.get(`${co(c)}/reports/balance-sheet${qs({ asOf })}`, S.BalanceSheet),
    generalLedger: (c: string, q: { accountId?: string; from?: string; to?: string }) =>
      http.get(`${co(c)}/reports/general-ledger${qs(q)}`, S.GeneralLedger),
    overview: (c: string) => http.get(`${co(c)}/reports/overview`, S.Overview),
  },
  audit: {
    list: (
      c: string,
      q: {
        entityType?: string;
        entityId?: string;
        action?: string;
        actor?: string;
        before?: string | number;
        limit?: number;
      },
    ) => http.get(`${co(c)}/audit${qs(q)}`, S.AuditPage),
  },
};

export interface JournalLineInput {
  accountId: string;
  debit: string;
  credit: string;
  description?: string;
}
export interface JournalInput {
  transactionDate: string;
  description: string;
  reference?: string;
  lines: JournalLineInput[];
}
export interface ExpenseInput {
  vendorId: string | null;
  categoryId: string;
  description: string;
  expenseDate: string;
  dueDate: string | null;
  amount: string;
  taxAmount: string;
  currency: string;
  paymentMethod: string;
  paidFromBankAccountId: string | null;
  notes: string;
}
export interface VendorInput {
  code: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
  notes: string;
}
export interface ImportInput {
  bankAccountId: string;
  fileName: string;
  content: string;
  dateFormat: "iso" | "dmy" | "mdy";
}
