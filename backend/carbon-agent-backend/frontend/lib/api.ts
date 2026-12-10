const configuredBaseUrl = process.env.NEXT_PUBLIC_CARBONA_API_BASE_URL ?? "/api";

export const API_BASE_URL = configuredBaseUrl.replace(/\/+$/, "") || "/api";

export function apiUrl(path: string): string {
  const normalizedPath = path.replace(/^\/+/, "");
  return `${API_BASE_URL}/${normalizedPath}`;
}
