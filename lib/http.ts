export async function api<T = unknown>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(body?.error || `Request failed (${response.status})`);
  if (body === null) throw new Error("Server returned an invalid response");
  return body as T;
}
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Request failed";
