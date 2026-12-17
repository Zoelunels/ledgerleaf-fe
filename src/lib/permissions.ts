import type { Role } from "./api/schemas";

export type Permission =
  | "audit.read"
  | "accounts.write"
  | "periods.close"
  | "periods.reopen"
  | "journals.write"
  | "journals.post"
  | "journals.reverse"
  | "expenses.write"
  | "expenses.approve"
  | "expenses.post"
  | "vendors.write"
  | "banking.write"
  | "reconciliation.write"
  | "members.manage"
  | "settings.write";

const ACCOUNTING: Role[] = ["owner", "admin", "accountant"];

/**
 * Mirrors the API's permission matrix (backend docs/API.md, "Roles and permissions") so the UI can hide or disable
 * controls a role cannot use. This is a convenience only: the API enforces every rule and answers 403 regardless.
 */
export const PERMISSIONS: Record<Permission, Role[]> = {
  "audit.read": ACCOUNTING,
  "accounts.write": ACCOUNTING,
  "periods.close": ACCOUNTING,
  "periods.reopen": ["owner"],
  "journals.write": ACCOUNTING,
  "journals.post": ACCOUNTING,
  "journals.reverse": ACCOUNTING,
  "expenses.write": ACCOUNTING,
  "expenses.approve": ["owner", "admin", "approver"],
  "expenses.post": ACCOUNTING,
  "vendors.write": ACCOUNTING,
  "banking.write": ACCOUNTING,
  "reconciliation.write": ACCOUNTING,
  "members.manage": ["owner", "admin"],
  "settings.write": ["owner", "admin"],
};

export const can = (role: Role | null | undefined, p: Permission): boolean => !!role && PERMISSIONS[p].includes(role);
