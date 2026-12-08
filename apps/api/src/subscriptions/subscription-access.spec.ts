import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { BILLING_ACCESS } from "./subscription.decorator";

// Token verification is injected below; avoid loading the ESM JWT adapter in Jest.
jest.mock("@nestjs/jwt", () => ({ JwtService: class {} }));

describe("subscription API access", () => {
  function setup(allowed: boolean, until: Date | null = null) {
    const request = { header: () => undefined, cookies: { gym_access: "token" } };
    const context = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => request }) };
    const reflector = { getAllAndOverride: (key: string) => key === BILLING_ACCESS && allowed };
    const user = { id: "u1", tenantId: "t1", roles: [{ role: { name: "Owner", permissions: [] } }], branches: [], tenant: { trialEndsAt: null, subscriptionPaidUntil: null, accessOverrideUntil: until } };
    return { guard: new JwtAuthGuard(reflector as any, { verifyAsync: async () => ({ kind: "access", sub: "u1", sid: "s1" }) } as any, { user: { findFirst: async () => user } } as any), context };
  }
  it("blocks ordinary APIs for an expired Owner", async () => {
    const { guard, context } = setup(false);
    await expect(guard.canActivate(context as any)).rejects.toThrow("Subscription payment required");
  });
  it("keeps authenticated billing routes available after expiry", async () => {
    const { guard, context } = setup(true);
    await expect(guard.canActivate(context as any)).resolves.toBe(true);
  });
  it("restores API access only for the duration of an exception", async () => {
    const active = setup(false, new Date(Date.now() + 60000));
    await expect(active.guard.canActivate(active.context as any)).resolves.toBe(true);
    const expired = setup(false, new Date(Date.now() - 1));
    await expect(expired.guard.canActivate(expired.context as any)).rejects.toThrow();
  });
});
