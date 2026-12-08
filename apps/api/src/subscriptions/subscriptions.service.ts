import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { PrismaService } from "../common/prisma.service";
import type { AuthPrincipal } from "../auth/auth.types";
import type { PlatformPrincipal } from "../platform/platform.types";
import type { SavePlatformBillingDto } from "./platform-billing.dto";
import { subscriptionAccess } from "./subscription-policy";

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}
  async billingSettings() {
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "PlatformBillingSettings" WHERE "id" = 'platform' FOR SHARE`;
      const config = await tx.platformBillingSettings.findUniqueOrThrow({ where: { id: "platform" } });
      const plans = await tx.platformSubscriptionPlan.findMany({ orderBy: { months: "asc" } });
      return { ...config, plans };
    });
  }

  async saveBillingSettings(admin: PlatformPrincipal, dto: SavePlatformBillingDto) {
    const expected = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"];
    if (new Set(dto.plans.map(p => p.code)).size !== 4 || dto.plans.some(p => !expected.includes(p.code))) throw new BadRequestException("Include each of the four plans exactly once");
    if (!dto.plans.some(p => p.isActive)) throw new BadRequestException("Keep at least one subscription plan active");
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "PlatformBillingSettings" WHERE "id" = 'platform' FOR UPDATE`;
      const before = await tx.platformBillingSettings.findUniqueOrThrow({ where: { id: "platform" } });
      if (before.revision !== dto.revision) throw new ConflictException("Settings changed. Reload before saving your changes.");
      const previousPlans = await tx.platformSubscriptionPlan.findMany({ orderBy: { months: "asc" } });
      for (const plan of dto.plans) await tx.platformSubscriptionPlan.update({ where: { code: plan.code }, data: { name: plan.name.trim(), subtotalMinor: plan.subtotalMinor, isActive: plan.isActive } });
      const updated = await tx.platformBillingSettings.update({ where: { id: "platform" }, data: { taxRateBps: dto.taxRateBps, revision: { increment: 1 } } });
      await tx.platformAuditEvent.create({ data: { platformAdminId: admin.platformAdminId, action: "UPDATE_TENANT", entityType: "PlatformBillingSettings", entityId: "platform", metadata: { before: { taxRateBps: before.taxRateBps, plans: previousPlans.map(p => ({ code: p.code, name: p.name, subtotalMinor: p.subtotalMinor, isActive: p.isActive })) }, after: { taxRateBps: dto.taxRateBps, plans: dto.plans.map(p => ({ ...p, name: p.name.trim() })) }, revision: updated.revision } } });
      return { ...updated, plans: await tx.platformSubscriptionPlan.findMany({ orderBy: { months: "asc" } }) };
    });
  }

  async summary(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException("Gym not found");
    const { taxRateBps, plans, revision } = await this.billingSettings();
    return { billingRevision: revision, access: subscriptionAccess(tenant), trialEndsAt: tenant.trialEndsAt, paidUntil: tenant.subscriptionPaidUntil, overrideUntil: tenant.accessOverrideUntil, plan: tenant.subscriptionPlan, currency: "INR", taxRateBps,
      plans: plans.filter(plan => plan.isActive).map(plan => ({ ...plan, taxMinor: taxRateBps === null ? null : Math.round(plan.subtotalMinor * taxRateBps / 10000) })) };
  }
  async payment(user: AuthPrincipal, code: string, revision?: number) {
    if (!user.roles.includes("Owner")) throw new ForbiddenException("Only the gym Owner can pay the platform subscription");
    const token = randomBytes(32).toString("base64url");
    const charge = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "PlatformBillingSettings" WHERE "id" = 'platform' FOR SHARE`;
      const settings = await tx.platformBillingSettings.findUniqueOrThrow({ where: { id: "platform" } });
      if (settings.revision !== revision) throw new ConflictException("Plan prices or GST changed. Refresh subscription plans before paying.");
      if (settings.taxRateBps === null) throw new ServiceUnavailableException("Platform GST configuration is pending. Contact support.");
      const plan = await tx.platformSubscriptionPlan.findUnique({ where: { code } });
      if (!plan?.isActive) throw new BadRequestException("Subscription plan is unavailable");
      const taxMinor = Math.round(plan.subtotalMinor * settings.taxRateBps / 10000);
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${user.tenantId} FOR UPDATE`;
      const created = await tx.platformCharge.create({ data: { tenantId: user.tenantId, description: `Gym Growth OS ${plan.name} subscription`, subscriptionMonths: plan.months, subscriptionPlanCode: plan.code, subtotalMinor: plan.subtotalMinor, taxRateBps: settings.taxRateBps, taxMinor, amountMinor: plan.subtotalMinor + taxMinor, currency: "INR", tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600000) } });
      await tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action: "PAYMENT", entityType: "PlatformCharge", entityId: created.id, metadata: { plan: plan.code, subtotalMinor: plan.subtotalMinor, taxMinor } } });
      return created;
    });
    return { id: charge.id, url: `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/pay/${token}` };
  }
  async extend(admin: PlatformPrincipal, tenantId: string, days: number, reason: string) {
    return this.prisma.$transaction(async tx => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw new NotFoundException("Gym not found");
      if (!["ACTIVE", "TRIAL"].includes(tenant.status)) throw new BadRequestException("Reactivate the tenant before granting billing access");
      const until = new Date(Date.now() + days * 86400000);
      await tx.tenant.update({ where: { id: tenantId }, data: { accessOverrideUntil: until } });
      await tx.platformAuditEvent.create({ data: { platformAdminId: admin.platformAdminId, tenantId, action: "UPDATE_TENANT", entityType: "SubscriptionAccess", entityId: tenantId, metadata: { days, reason: reason.trim(), previousUntil: tenant.accessOverrideUntil?.toISOString() ?? null, until: until.toISOString() } } });
      return { overrideUntil: until };
    });
  }
}
