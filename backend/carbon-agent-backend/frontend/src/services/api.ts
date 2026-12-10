const apiBaseUrl = (process.env.NEXT_PUBLIC_CARBONA_API_BASE_URL ?? "/api").replace(
  /\/+$/,
  "",
);

export function apiUrl(path: string): string {
  return `${apiBaseUrl}/${path.replace(/^\/+/, "")}`;
}

export async function responseError(response: Response, fallback: string): Promise<Error> {
  const payload = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  const detail = payload?.detail;
  if (typeof detail === "string" && detail) return new Error(detail);
  if (detail && typeof detail === "object") {
    return new Error(JSON.stringify(detail) || fallback);
  }
  return new Error(fallback);
}
