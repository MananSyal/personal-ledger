import type { ApiResult } from "./api";

export class ApiClientError extends Error {
  constructor(message: string, public fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

export async function api<T = unknown>(method: "POST" | "PATCH" | "DELETE" | "GET", url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: body !== undefined ? { "Content-Type": "application/json" } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiClientError("Can't reach the server. Check your connection and try again.");
  }
  let json: ApiResult<T>;
  try {
    json = await res.json();
  } catch {
    throw new ApiClientError("Unexpected server response.");
  }
  if (!json.ok) throw new ApiClientError(json.error, json.fieldErrors);
  return json.data;
}
