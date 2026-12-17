export const DEMO_NOTE =
  "This company is a demo with synthetic data: invented vendors, amounts and bank rows. Nothing here is real.";

export const EXPENSE_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  posted: "Posted",
  reversed: "Reversed",
};

/** Colour classes per status. Every chip also carries its text label, so colour is never the only signal. */
export const STATUS_STYLE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  submitted: "bg-sky-100 text-sky-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  posted: "bg-teal-100 text-teal-800",
  reversed: "bg-amber-100 text-amber-900",
  open: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-200 text-slate-700",
  completed: "bg-teal-100 text-teal-800",
  paid: "bg-teal-100 text-teal-800",
  unpaid: "bg-amber-100 text-amber-900",
  matched: "bg-teal-100 text-teal-800",
  unmatched: "bg-amber-100 text-amber-900",
  active: "bg-teal-100 text-teal-800",
  inactive: "bg-slate-200 text-slate-700",
};

export const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  accountant: "Accountant",
  approver: "Approver",
  viewer: "Viewer",
};

export const ROLE_HELP: Record<string, string> = {
  owner: "Everything, including reopening closed periods.",
  admin: "Manage members and settings, plus all accounting work.",
  accountant: "Post, reverse, import and reconcile. Cannot approve expenses.",
  approver: "Approve or reject submitted expenses. Read-only elsewhere.",
  viewer: "Read-only access to everything except the audit log.",
};

export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  asset: "Asset",
  liability: "Liability",
  equity: "Equity",
  revenue: "Revenue",
  expense: "Expense",
};

export const SOURCE_LABEL: Record<string, string> = {
  manual: "Manual",
  expense: "Expense",
  expense_payment: "Expense payment",
  reversal: "Reversal",
  opening: "Opening balance",
  external: "External",
};

export const PAYMENT_METHODS = [
  ["bank_transfer", "Bank transfer"],
  ["cash", "Cash"],
  ["card", "Card"],
  ["other", "Other"],
] as const;

/** "expense.rejected" becomes "Expense rejected". */
export function actionLabel(action: string): string {
  const s = action.replace(/[._]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
