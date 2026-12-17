import { z } from "zod";

/**
 * Response schemas for the fields this app reads. Objects are "loose": extra fields from a newer API pass through,
 * but a missing or mistyped field the UI relies on fails loudly (ApiError "CONTRACT"). Money is always a decimal
 * string, never a number.
 */
const obj = z.looseObject;
const money = z.string();
const date = z.string();
const ts = z.string();
const id = z.string();

export const ApiErrorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.unknown().optional(),
  }),
});

export const Role = z.enum(["owner", "admin", "accountant", "approver", "viewer"]);
export type Role = z.infer<typeof Role>;

export const User = obj({ id, email: z.string(), name: z.string() });
export type User = z.infer<typeof User>;
export const AuthResponse = obj({ token: z.string(), expiresIn: z.number(), user: User });

export const Company = obj({
  id,
  name: z.string(),
  baseCurrency: z.string(),
  isDemo: z.boolean(),
  role: Role,
  createdAt: ts,
});
export type Company = z.infer<typeof Company>;
export const CompanyList = obj({ items: z.array(Company) });
export const CompanyDetail = Company.extend({
  payablesAccountId: id.nullable(),
  inputTaxAccountId: id.nullable(),
  allowSelfApproval: z.boolean(),
});
export type CompanyDetail = z.infer<typeof CompanyDetail>;

export const Member = obj({ userId: id, name: z.string(), email: z.string(), role: Role, createdAt: ts });
export type Member = z.infer<typeof Member>;
export const MemberList = obj({ items: z.array(Member) });

export const AccountType = z.enum(["asset", "liability", "equity", "revenue", "expense"]);
export type AccountType = z.infer<typeof AccountType>;
export const ReportGroup = z.enum(["operating", "cogs", "other"]);
export const Account = obj({
  id,
  code: z.string(),
  name: z.string(),
  type: AccountType,
  normalBalance: z.enum(["debit", "credit"]),
  reportGroup: ReportGroup,
  parentId: id.nullable(),
  description: z.string(),
  isActive: z.boolean(),
  hasActivity: z.boolean(),
  hasChildren: z.boolean(),
  totalDebit: money,
  totalCredit: money,
  balance: money,
});
export type Account = z.infer<typeof Account>;
export const AccountList = obj({ items: z.array(Account) });

export const Period = obj({
  id,
  year: z.number(),
  month: z.number(),
  startDate: date,
  endDate: date,
  status: z.enum(["open", "closed"]),
  closedAt: ts.nullable(),
  closedByName: z.string().nullable(),
  reopenedAt: ts.nullable(),
  journalCount: z.number(),
  draftCount: z.number(),
});
export type Period = z.infer<typeof Period>;
export const PeriodList = obj({ items: z.array(Period) });

export const JournalStatus = z.enum(["draft", "posted", "reversed"]);
export type JournalStatus = z.infer<typeof JournalStatus>;
const Actor = obj({ id: id.nullable(), name: z.string().nullable() });
export const JournalSummary = obj({
  id,
  number: z.string().nullable(),
  status: JournalStatus,
  transactionDate: date,
  postingDate: date.nullable(),
  description: z.string(),
  reference: z.string(),
  sourceType: z.string(),
  sourceId: id.nullable(),
  sourceRef: z.string().nullable(),
  currency: z.string(),
  reversesId: id.nullable(),
  reversedById: id.nullable(),
  reversalReason: z.string().nullable(),
  createdBy: Actor,
  postedBy: Actor,
  createdAt: ts,
  postedAt: ts.nullable(),
  totalDebit: money,
  totalCredit: money,
});
export type JournalSummary = z.infer<typeof JournalSummary>;
export const JournalLine = obj({
  id,
  lineNo: z.number(),
  accountId: id,
  accountCode: z.string(),
  accountName: z.string(),
  debit: money,
  credit: money,
  description: z.string(),
});
export const Journal = JournalSummary.extend({ lines: z.array(JournalLine) });
export type Journal = z.infer<typeof Journal>;
export const JournalPage = obj({ items: z.array(JournalSummary), limit: z.number(), offset: z.number() });
export const ReverseResult = obj({ original: Journal, reversal: Journal });

export const ExpenseStatus = z.enum(["draft", "submitted", "approved", "rejected", "posted", "reversed"]);
export type ExpenseStatus = z.infer<typeof ExpenseStatus>;
export const PaymentStatus = z.enum(["unpaid", "paid"]);
export const Expense = obj({
  id,
  number: z.string(),
  vendorId: id.nullable(),
  vendorName: z.string().nullable(),
  categoryId: id,
  categoryName: z.string(),
  description: z.string(),
  expenseDate: date,
  dueDate: date.nullable(),
  amount: money,
  taxAmount: money,
  currency: z.string(),
  paymentMethod: z.string(),
  paidFromBankAccountId: id.nullable(),
  paidFromBankName: z.string().nullable(),
  paymentStatus: PaymentStatus,
  paidDate: date.nullable(),
  paymentJournalId: id.nullable(),
  status: ExpenseStatus,
  journalId: id.nullable(),
  journalNumber: z.string().nullable(),
  notes: z.string(),
  createdBy: id,
  createdByName: z.string(),
  submittedBy: id.nullable(),
  createdAt: ts,
});
export type Expense = z.infer<typeof Expense>;
export const ExpensePage = obj({ items: z.array(Expense), limit: z.number(), offset: z.number(), total: z.number() });
export const ExpenseEvent = obj({
  id,
  action: z.string(),
  fromStatus: z.string().nullable(),
  toStatus: z.string(),
  actorName: z.string(),
  note: z.string(),
  createdAt: ts,
});
export const Attachment = obj({
  id,
  fileName: z.string(),
  contentType: z.string(),
  sizeBytes: z.number(),
  createdAt: ts,
});
export const ExpenseDetail = Expense.extend({ events: z.array(ExpenseEvent), attachments: z.array(Attachment) });
export type ExpenseDetail = z.infer<typeof ExpenseDetail>;
/** Response of POST /expenses/:id/post and /pay. */
export const ExpenseResult = obj({ expense: ExpenseDetail, journal: Journal });

export const Category = obj({
  id,
  name: z.string(),
  accountId: id,
  accountCode: z.string(),
  accountName: z.string(),
  isActive: z.boolean(),
});
export type Category = z.infer<typeof Category>;
export const CategoryList = obj({ items: z.array(Category) });

export const Vendor = obj({
  id,
  code: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  address: z.string(),
  taxId: z.string(),
  notes: z.string(),
  isActive: z.boolean(),
  expenseCount: z.number(),
});
export type Vendor = z.infer<typeof Vendor>;
export const VendorList = obj({ items: z.array(Vendor) });
export const VendorDetail = Vendor.extend({
  postedTotal: money,
  outstandingTotal: money,
  recentExpenses: z.array(
    obj({
      id,
      number: z.string(),
      description: z.string(),
      expenseDate: date,
      amount: money,
      currency: z.string(),
      status: z.string(),
      paymentStatus: z.string(),
    }),
  ),
});

export const BankAccount = obj({
  id,
  name: z.string(),
  bankName: z.string(),
  currency: z.string(),
  openingBalance: money,
  openingBalanceDate: date,
  ledgerAccountId: id,
  isActive: z.boolean(),
  ledgerCode: z.string(),
  ledgerName: z.string(),
  bookBalance: money,
  transactionCount: z.number(),
  unmatchedCount: z.number(),
  accountMask: z.string(),
});
export type BankAccount = z.infer<typeof BankAccount>;
export const BankAccountList = obj({ items: z.array(BankAccount) });

export const BankTransaction = obj({
  id,
  bankAccountId: id,
  sourceRow: z.number(),
  transactionDate: date,
  description: z.string(),
  reference: z.string(),
  debit: money,
  credit: money,
  amount: money,
  reconciliationStatus: z.string(),
});
export type BankTransaction = z.infer<typeof BankTransaction>;
export const BankTransactionPage = obj({ items: z.array(BankTransaction), limit: z.number(), offset: z.number() });

export const ImportBatch = obj({
  id,
  bankAccountName: z.string(),
  fileName: z.string(),
  fileSha256: z.string(),
  totalRows: z.number(),
  importedRows: z.number(),
  duplicateRows: z.number(),
  errorRows: z.number(),
  createdByName: z.string(),
  createdAt: ts,
});
export const ImportBatchList = obj({ items: z.array(ImportBatch) });
export const ImportPreview = obj({
  fileName: z.string(),
  totalRows: z.number(),
  newRows: z.number(),
  duplicateRows: z.number(),
  errorRows: z.number(),
  errors: z.array(obj({ sourceRow: z.number(), message: z.string() })),
  rows: z.array(
    obj({
      sourceRow: z.number(),
      date,
      description: z.string(),
      reference: z.string(),
      debit: money,
      credit: money,
      status: z.string(),
    }),
  ),
});
export type ImportPreview = z.infer<typeof ImportPreview>;
export const ImportResult = obj({
  id,
  totalRows: z.number(),
  importedRows: z.number(),
  duplicateRows: z.number(),
  errorRows: z.number(),
});

export const ReconSummary = obj({
  statementEndingBalance: money,
  computedStatementBalance: money,
  bookBalance: money,
  unmatchedBankNet: money,
  unmatchedBookNet: money,
  importGap: money,
  unexplainedDifference: money,
  balanced: z.boolean(),
});
export type ReconSummary = z.infer<typeof ReconSummary>;
export const Match = obj({
  id,
  bankTransactionId: id,
  journalLineId: id,
  amount: money,
  method: z.string(),
  note: z.string(),
  status: z.enum(["active", "unmatched"]),
  matchedByName: z.string(),
  matchedAt: ts,
  unmatchedByName: z.string().nullable().optional(),
  unmatchedAt: ts.nullable().optional(),
  unmatchReason: z.string().nullable().optional(),
  bankDate: date,
  bankDescription: z.string(),
  journalNumber: z.string(),
  postingDate: date,
});
export type Match = z.infer<typeof Match>;
export const MatchList = obj({ items: z.array(Match) });
export const Suggestion = obj({
  bankTransactionId: id,
  journalLineId: id,
  confidence: z.enum(["high", "medium"]),
  score: z.number(),
  dayDifference: z.number(),
  reasons: z.array(z.string()),
});
export type Suggestion = z.infer<typeof Suggestion>;
export const ReconOverview = obj({
  bankAccountId: id,
  asOf: date,
  summary: ReconSummary,
  progress: obj({
    totalBankTransactions: z.number(),
    matchedBankTransactions: z.number(),
    unmatchedBankTransactions: z.number(),
    unmatchedBookLines: z.number(),
    percentMatched: z.number(),
  }),
  unmatchedBank: z.array(
    obj({
      id,
      transactionDate: date,
      description: z.string(),
      reference: z.string(),
      amount: money,
      debit: money,
      credit: money,
    }),
  ),
  unmatchedBook: z.array(
    obj({
      lineId: id,
      journalId: id,
      journalNumber: z.string(),
      postingDate: date,
      reference: z.string(),
      description: z.string(),
      amount: money,
    }),
  ),
  suggestions: z.array(Suggestion),
  matches: z.array(Match),
});
export type ReconOverview = z.infer<typeof ReconOverview>;
// The list also carries names and timestamps; the create and detail responses carry only the core fields.
export const ReconSession = obj({
  id,
  bankAccountId: id,
  bankAccountName: z.string().optional(),
  statementDate: date,
  statementEndingBalance: money,
  status: z.enum(["open", "completed"]),
  createdByName: z.string().nullish(),
  createdAt: ts.optional(),
  completedAt: ts.nullish(),
});
export type ReconSession = z.infer<typeof ReconSession>;
export const ReconSessionList = obj({ items: z.array(ReconSession) });
export const ReconSessionDetail = ReconSession.extend({ summary: ReconSummary.optional() });

const Line = obj({ accountId: id, code: z.string(), name: z.string(), amount: money });
export const TrialBalance = obj({
  from: date.nullable(),
  to: date,
  basis: z.string(),
  rows: z.array(
    obj({ accountId: id, code: z.string(), name: z.string(), type: AccountType, debit: money, credit: money }),
  ),
  totalDebit: money,
  totalCredit: money,
  balanced: z.boolean(),
});
export type TrialBalance = z.infer<typeof TrialBalance>;
export const ProfitAndLoss = obj({
  from: date,
  to: date,
  revenue: z.array(Line),
  totalRevenue: money,
  costOfGoodsSold: z.array(Line),
  totalCostOfGoodsSold: money,
  grossProfit: money,
  operatingExpenses: z.array(Line),
  totalOperatingExpenses: money,
  operatingIncome: money,
  otherIncome: z.array(Line),
  totalOtherIncome: money,
  otherExpenses: z.array(Line),
  totalOtherExpenses: money,
  netIncome: money,
});
export type ProfitAndLoss = z.infer<typeof ProfitAndLoss>;
export const BalanceSheet = obj({
  asOf: date,
  assets: z.array(Line),
  totalAssets: money,
  liabilities: z.array(Line),
  totalLiabilities: money,
  equity: z.array(Line),
  totalEquityAccounts: money,
  netIncomeToDate: money,
  totalEquity: money,
  totalLiabilitiesAndEquity: money,
  balanced: z.boolean(),
  difference: money,
});
export type BalanceSheet = z.infer<typeof BalanceSheet>;
export const GeneralLedger = obj({
  from: date.nullable(),
  to: date.nullable(),
  sections: z.array(
    obj({
      account: obj({ id, code: z.string(), name: z.string(), type: AccountType, normalBalance: z.string() }),
      openingBalance: money,
      totalDebit: money,
      totalCredit: money,
      closingBalance: money,
      lines: z.array(
        obj({
          lineId: id,
          journalId: id,
          journalNumber: z.string(),
          transactionDate: date,
          postingDate: date,
          reference: z.string(),
          description: z.string(),
          debit: money,
          credit: money,
          runningBalance: money,
        }),
      ),
    }),
  ),
});
export type GeneralLedger = z.infer<typeof GeneralLedger>;

export const AuditEntry = obj({
  id: z.union([z.string(), z.number()]),
  actorName: z.string().nullable(),
  actorRole: z.string().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  before: z.unknown(),
  after: z.unknown(),
  requestId: z.string().nullable(),
  createdAt: ts,
});
export type AuditEntry = z.infer<typeof AuditEntry>;
export const AuditPage = obj({ items: z.array(AuditEntry), nextBefore: z.union([z.string(), z.number()]).nullable() });

export const Overview = obj({
  company: obj({ name: z.string(), baseCurrency: z.string(), isDemo: z.boolean() }),
  asOf: date,
  currentPeriod: obj({ year: z.number(), month: z.number(), status: z.string() }),
  counts: obj({
    pendingApprovals: z.number(),
    draftExpenses: z.number(),
    postedJournals: z.number(),
    draftJournals: z.number(),
    postedExpenses: z.number(),
  }),
  expenses: obj({ monthToDate: money, yearToDate: money }),
  cashAndBank: obj({ total: money, accounts: z.array(obj({ id, name: z.string(), bookBalance: money })) }),
  payables: obj({ outstanding: money }),
  reconciliation: obj({
    totalBankTransactions: z.number(),
    unmatchedBankTransactions: z.number(),
    percentMatched: z.number(),
  }),
  trend: z.array(obj({ month: z.string(), revenue: money, expenses: money })),
  recentActivity: z.array(
    obj({
      id: z.union([z.string(), z.number()]),
      actorName: z.string().nullable(),
      action: z.string(),
      entityType: z.string(),
      entityId: z.string().nullable(),
      createdAt: ts,
    }),
  ),
});
export type Overview = z.infer<typeof Overview>;
