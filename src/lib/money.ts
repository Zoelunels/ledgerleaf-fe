/**
 * Money on the client. Amounts are decimal STRINGS ("500000.0000") exactly as the API sends them; they are never
 * converted to JavaScript numbers. Where the UI must add or compare amounts the user is typing (the journal editor's
 * live balance), it uses scaled BigInt (value x 10 000), the same exact arithmetic as the backend.
 */
const SCALE = 4;
const FACTOR = 10n ** BigInt(SCALE);

/** True for "12", "12.5", "0.0001" (up to four decimals, no sign, no separators). */
export const isMoneyInput = (s: string): boolean => /^\d+(\.\d{1,4})?$/.test(s.trim());
export const isSignedMoney = (s: string): boolean => /^-?\d+(\.\d{1,4})?$/.test(s.trim());

/** "12.5" to 125000n. Throws on malformed input; call isMoneyInput / isSignedMoney first. */
export function toUnits(s: string): bigint {
  const t = s.trim();
  if (!isSignedMoney(t)) throw new Error(`Not a money amount: ${s}`);
  const neg = t.startsWith("-");
  const [int, frac = ""] = (neg ? t.slice(1) : t).split(".");
  const v = BigInt(int!) * FACTOR + BigInt(frac.padEnd(SCALE, "0"));
  return neg ? -v : v;
}

/** 125000n to "12.5000". */
export function fromUnits(v: bigint): string {
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const int = abs / FACTOR;
  const frac = (abs % FACTOR).toString().padStart(SCALE, "0");
  return `${neg ? "-" : ""}${int}.${frac}`;
}

/** Sum of decimal strings; empty and invalid entries count as zero (they are flagged separately by the form). */
export function sumUnits(values: string[]): bigint {
  return values.reduce((s, v) => s + (isMoneyInput(v) ? toUnits(v) : 0n), 0n);
}

/**
 * Display format: thousands separators, at least two decimals, up to four when they are significant.
 * "500000.0000" is "500,000.00" and "1234.5678" stays "1,234.5678". String-based, so there is no rounding.
 */
export function formatMoney(s: string | null | undefined): string {
  if (s === null || s === undefined || s === "") return "";
  if (!isSignedMoney(s)) return s;
  const neg = s.startsWith("-");
  const [int, frac = ""] = (neg ? s.slice(1) : s).split(".");
  let f = frac.replace(/0+$/, "");
  if (f.length < 2) f = f.padEnd(2, "0");
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${grouped}.${f}`;
}

/** True when the amount is exactly zero. */
export const isZero = (s: string): boolean => isSignedMoney(s) && toUnits(s) === 0n;
export const isNegative = (s: string): boolean => isSignedMoney(s) && toUnits(s) < 0n;
