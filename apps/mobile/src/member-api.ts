export type MemberProfile = {
  firstName: string;
  lastName: string;
  memberNumber: string;
  branchName: string;
  gym: { slug: string; name: string; color: string };
};

export type MemberSession = {
  member: MemberProfile;
  accessToken: string;
  refreshToken: string;
};

export class MemberRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function workspaceOrigin() {
  const value = process.env.EXPO_PUBLIC_WORKSPACE_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(__DEV__ && url.protocol === "http:")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

async function memberRequest<T>(origin: string, path: string, options?: { data?: object; accessToken?: string }): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options?.data) headers.set("Content-Type", "application/json");
  if (options?.accessToken) headers.set("Authorization", `Bearer ${options.accessToken}`);
  const response = await fetch(`${origin}/v1/member${path}`, {
    headers, method: options?.data ? "POST" : "GET",
    body: options?.data ? JSON.stringify(options.data) : undefined,
    credentials: "omit",
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string | string[] } | null;
    const message = Array.isArray(payload?.message) ? payload.message.join(". ") : payload?.message;
    throw new MemberRequestError(response.status, message || "Gym Growth OS could not complete this request.");
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export const activateMember = (origin: string, activationCode: string, password: string) =>
  memberRequest<MemberSession>(origin, "/auth/activate", { data: { activationCode, password } });
export const signInMember = (origin: string, workspace: string, memberNumber: string, password: string) =>
  memberRequest<MemberSession>(origin, "/auth/login", { data: { workspace, memberNumber, password } });
export const refreshMember = (origin: string, refreshToken: string) =>
  memberRequest<MemberSession>(origin, "/auth/refresh", { data: { refreshToken } });
export const revokeMember = (origin: string, refreshToken: string) =>
  memberRequest<void>(origin, "/auth/logout", { data: { refreshToken } });
export const readMember = (origin: string, accessToken: string) =>
  memberRequest<MemberProfile>(origin, "/me", { accessToken });
