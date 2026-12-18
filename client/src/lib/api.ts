import type { CheckIssue } from "@shared/domain";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public issues?: CheckIssue[],
  ) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && window.location.pathname !== "/login") window.location.assign("/login");
    throw new ApiError(response.status, data.error ?? "Request failed", data.issues);
  }
  return data as T;
}

export const fetcher = <T>(path: string) => api<T>(path);
