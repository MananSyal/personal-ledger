// Money helpers. All stored values are integers in MINOR units (paise/cents).
// Every supported currency uses 2 decimal places, so minor = major * 100.

export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: "INR", symbol: "₹", name: "Indian Rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", name: "Euro", locale: "en-IE" },
  { code: "GBP", symbol: "£", name: "British Pound", locale: "en-GB" },
  { code: "AED", symbol: "AED", name: "UAE Dirham", locale: "en-AE" },
  { code: "CAD", symbol: "CA$", name: "Canadian Dollar", locale: "en-CA" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", locale: "en-AU" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", locale: "en-SG" },
];

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code);
/** 1,000 crore per amount. Keeps even thousands of maximum-size rows inside Number's exact integer range. */
export const MAX_MINOR = 1_000_000_000_000;

export function currencyInfo(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

/**
 * Parse a user-entered decimal string into integer minor units without ever
 * going through floating point. Returns null if the input is not a valid
 * amount with at most 2 decimals. Negative values are allowed only when
 * `allowNegative` is set (e.g. credit-card opening balances).
 */
export function parseAmountToMinor(
  input: string | number,
  allowNegative = false,
): number | null {
  let s = typeof input === "number" ? input.toString() : input;
  s = s.trim();
  // Commas are accepted only as thousands separators (1,234.50 or 12,34,567), so a
  // decimal comma such as "12,50" is rejected instead of silently becoming 1250.
  if (s.includes(",")) {
    if (!/^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(s)) return null;
    s = s.replaceAll(",", "");
  }
  if (/e/i.test(s)) return null;
  const m = /^(-)?(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  if (m[1] && !allowNegative) return null;
  const whole = Number(m[2]);
  const frac = Number((m[3] ?? "").padEnd(2, "0") || "0");
  const minor = whole * 100 + frac;
  if (minor > MAX_MINOR) return null;
  return m[1] ? -minor : minor;
}

/** Minor units -> plain decimal string such as "1234.50" (for form inputs). */
export function minorToInput(minor: number): string {
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

const nfCache = new Map<string, Intl.NumberFormat>();
function nf(currency: string, compact: boolean, fractionless: boolean) {
  const key = `${currency}|${compact}|${fractionless}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(currencyInfo(currency).locale, {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      minimumFractionDigits: compact || fractionless ? 0 : 2,
      maximumFractionDigits: compact ? 1 : fractionless ? 0 : 2,
    });
    nfCache.set(key, f);
  }
  return f;
}

export interface FormatOptions {
  compact?: boolean;
  /** Prefix + for positive values (useful for deltas). */
  signed?: boolean;
  /** Hide the decimals when the value is a whole amount. */
  trimWhole?: boolean;
}

export function formatMoney(
  minor: number,
  currency: string,
  opts: FormatOptions = {},
): string {
  const fractionless = !!opts.trimWhole && minor % 100 === 0;
  const text = nf(currency, !!opts.compact, fractionless).format(minor / 100);
  return opts.signed && minor > 0 ? `+${text}` : text;
}

/** Format a percent with at most one decimal. */
export function formatPercent(value: number, signed = false): string {
  const rounded = Math.round(value * 10) / 10;
  const text = `${Math.abs(rounded)}%`;
  if (rounded < 0) return `−${text}`;
  return signed && rounded > 0 ? `+${text}` : text;
}
