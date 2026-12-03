const BASE = "/api/v1";
let csrfToken = "";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = options.method ?? "GET";
  if (!["GET", "HEAD"].includes(method) && !csrfToken) {
    const response = await fetch(`${BASE}/auth/csrf`, {
      credentials: "include",
    });
    if (!response.ok)
      throw new Error(
        "Could not establish a secure session. Refresh and try again.",
      );
    csrfToken = (await response.json()).token;
  }
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD"].includes(method)) headers.set("X-XSRF-TOKEN", csrfToken);
  const response = await fetch(BASE + path, {
    ...options,
    headers,
    credentials: "include",
  });
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 403) csrfToken = "";
    if (response.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("session-expired"));
    throw new ApiError(
      response.status,
      data?.message ?? `Request failed (${response.status}).`,
    );
  }
  return data as T;
}
export const body = (value: unknown) => JSON.stringify(value);
export type User = { id: string; email: string; fullName: string };
export type Family = {
  id: string;
  name: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
};
export type Member = {
  userId: string;
  email: string;
  fullName: string;
  role: Family["role"];
  leaveRequested?: boolean;
};
export type Device = {
  id: string;
  userId: string;
  deviceName: string;
  platform: string;
  managementStatus: string;
};
export type Policy = {
  id: string;
  name: string;
  version: number;
  rules: Record<string, string>;
};
export type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  createdBy: string;
  status: string;
};
export type Audit = {
  id: string;
  action: string;
  actorName: string;
  createdAt: string;
};
