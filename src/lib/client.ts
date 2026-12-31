import type { ApiResult } from "./api";

/** A stalled connection must end in a message, never an endless spinner. */
const TIMEOUT_MS = 20_000;

export class ApiClientError extends Error {
  constructor(message: string, public fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

export async function api<T = unknown>(method: "POST" | "PATCH" | "DELETE" | "GET", url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: body !== undefined ? { "Content-Type": "application/json" } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") {
      throw new ApiClientError("This is taking too long. Check your connection, then refresh to see whether it was saved before trying again.");
    }
    throw new ApiClientError("Can't reach the server. Check your connection and try again.");
  }
  let json: ApiResult<T>;
  try {
    json = await res.json();
  } catch {
    throw new ApiClientError("The response was interrupted. Refresh to see whether it was saved before trying again.");
  }
  if (!json.ok) throw new ApiClientError(json.error, json.fieldErrors);
  return json.data;
}
