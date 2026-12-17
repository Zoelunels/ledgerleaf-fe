import { api } from "./api";

/** Lookup lists that several forms need. Loaded on demand from the API, never hard-coded. */
export async function loadExpenseLookups(companyId: string) {
  const [categories, vendors, banks] = await Promise.all([
    api.expenses.categories(companyId),
    api.vendors.list(companyId),
    api.banking.accounts(companyId),
  ]);
  return { categories: categories.items, vendors: vendors.items, banks: banks.items };
}
