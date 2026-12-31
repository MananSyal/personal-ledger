export type RawParams = Record<string, string | string[] | undefined>;

/** URLs can repeat a parameter (?q=a&q=b); keep the first value of each. */
export function single(raw: RawParams): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
}
