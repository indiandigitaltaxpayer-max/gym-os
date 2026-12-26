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

export type MemberHomeData = {
  membership: { planName: string; status: "PENDING" | "ACTIVE" | "FROZEN" | "EXPIRED" | "CANCELLED"; endsAt: string } | null;
  gymPassAvailable: boolean;
  outstandingMinor: number;
  currency: string;
  timezone: string;
};
export type MemberGymPass = { qrDataUrl: string; validForMs: number };
export type MemberVisit = { id: string; checkedInAt: string; source: string; branch: { name: string; timezone: string } };
export type MemberVisitPage = { items: MemberVisit[]; nextCursor: string | null };
export type CheckoutMethod = "RAZORPAY" | "DIRECT_UPI";
export type MemberDue = { id: string; invoiceNumber: string; dueAt: string; totalMinor: number; paidMinor: number };
export type MemberReceipt = {
  id: string; receiptNumber: string; amountMinor: number; paidAt: string; method: string;
  invoice: { invoiceNumber: string; branch: { name: string } };
};
export type MemberReceiptDetail = MemberReceipt & {
  currency: string; timezone: string; gymName: string; memberName: string; memberNumber: string;
};
type BillingPage<T> = { items: T[]; nextCursor: string | null; currency: string; timezone: string };
export type MemberDuePage = BillingPage<MemberDue> & { methods: CheckoutMethod[] };
export type MemberReceiptPage = BillingPage<MemberReceipt>;
export type AuthorizedMemberRequest = <T>(request: (origin: string, accessToken: string) => Promise<T>) => Promise<T>;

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

async function memberRequest<T>(origin: string, path: string, options?: { data?: object; accessToken?: string; timeoutMs?: number }): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options?.data) headers.set("Content-Type", "application/json");
  if (options?.accessToken) headers.set("Authorization", `Bearer ${options.accessToken}`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 45_000);
  try {
    const response = await fetch(`${origin}/v1/member${path}`, {
      headers, method: options?.data ? "POST" : "GET",
      body: options?.data ? JSON.stringify(options.data) : undefined,
      credentials: "omit", signal: controller.signal,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { message?: string | string[] } | null;
      const message = Array.isArray(payload?.message) ? payload.message.join(". ") : payload?.message;
      throw new MemberRequestError(response.status, message || "Gym Growth OS could not complete this request.");
    }
    return response.status === 204 ? undefined as T : await response.json() as T;
  } finally {
    clearTimeout(timer);
  }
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
export const readMemberHome = (origin: string, accessToken: string) =>
  memberRequest<MemberHomeData>(origin, "/home", { accessToken });
export const createMemberGymPass = (origin: string, accessToken: string) =>
  memberRequest<MemberGymPass>(origin, "/gym-pass", { accessToken, data: {}, timeoutMs: 15_000 });
export const readMemberVisits = (origin: string, accessToken: string, before?: string) =>
  memberRequest<MemberVisitPage>(origin, before ? `/visits?before=${encodeURIComponent(before)}` : "/visits", { accessToken });

function billingPage(path: "dues" | "receipts", before?: string) {
  return `/billing/${path}${before ? `?before=${encodeURIComponent(before)}` : ""}`;
}
export const readMemberDues = (origin: string, accessToken: string, before?: string) =>
  memberRequest<MemberDuePage>(origin, billingPage("dues", before), { accessToken });
export const readMemberReceipts = (origin: string, accessToken: string, before?: string) =>
  memberRequest<MemberReceiptPage>(origin, billingPage("receipts", before), { accessToken });
export const readMemberReceipt = (origin: string, accessToken: string, id: string) =>
  memberRequest<MemberReceiptDetail>(origin, `/billing/receipts/${encodeURIComponent(id)}`, { accessToken });
export const startMemberCheckout = (origin: string, accessToken: string, id: string, method: CheckoutMethod) =>
  memberRequest<{ url: string; expiresAt: string }>(origin, `/billing/dues/${encodeURIComponent(id)}/checkout`, { accessToken, data: { method } });
