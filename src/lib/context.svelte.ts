import { api } from "./api";
import type { Company, Role } from "./api/schemas";
import { can, type Permission } from "./permissions";

const PREFS = "ledgerleaf.prefs";

function readPrefs(): { companyId?: string } {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? "{}") as { companyId?: string };
  } catch {
    return {};
  }
}

/** Picks the remembered id if it still exists, otherwise the first available one. */
export function pick<T>(items: T[], id: string | undefined, idOf: (t: T) => string): T | null {
  return items.find((i) => idOf(i) === id) ?? items[0] ?? null;
}

/**
 * The current company. Only its id is remembered (localStorage, no secrets); the data itself is always reloaded from
 * the API. The role comes from the API and only decides which controls are shown, never what is allowed.
 */
class AppContext {
  companies = $state<Company[]>([]);
  company = $state<Company | null>(null);
  loading = $state(false);
  error = $state<unknown>(null);
  loaded = $state(false);

  get cid() {
    return this.company?.id ?? "";
  }
  get role(): Role | null {
    return this.company?.role ?? null;
  }
  get currency() {
    return this.company?.baseCurrency ?? "";
  }
  can(p: Permission) {
    return can(this.role, p);
  }

  async load(preferId?: string) {
    this.loading = true;
    this.error = null;
    try {
      this.companies = (await api.companies.list()).items;
      this.company = pick(this.companies, preferId ?? readPrefs().companyId, (c) => c.id);
      this.save();
      this.loaded = true;
    } catch (err) {
      this.error = err;
    } finally {
      this.loading = false;
    }
  }

  select(id: string) {
    this.company = this.companies.find((c) => c.id === id) ?? null;
    this.save();
  }

  save() {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ companyId: this.company?.id }));
    } catch {
      /* storage unavailable: the preference is optional */
    }
  }

  reset() {
    this.companies = [];
    this.company = null;
    this.loaded = false;
  }
}

export const ctx = new AppContext();
