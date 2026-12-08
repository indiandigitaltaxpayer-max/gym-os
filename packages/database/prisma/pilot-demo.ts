import { PrismaClient } from "@prisma/client";
import { hash } from "argon2";
import { ROLE_PERMISSIONS, RoleName } from "../src/permissions.ts";

const prisma = new PrismaClient();
const DEMO_TENANT_ID = "tenant_gymgrowthos_pilot_demo";
const DEMO_TENANT_SLUG = "gymgrowthos-pilot-demo";
const DEMO_BRANCH_ID = "branch_gymgrowthos_pilot_demo";
const runtimeProcess = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process;

const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const startOfToday = () => {
  const value = new Date();
  value.setHours(0, 0, 0, 0);
  return value;
};

async function main() {
  const ownerEmail = runtimeProcess.env.DEMO_OWNER_EMAIL?.trim().toLowerCase();
  const ownerPassword = runtimeProcess.env.DEMO_OWNER_PASSWORD;
  if (!ownerEmail) throw new Error("Set DEMO_OWNER_EMAIL in .env for the isolated demo gym.");

  const [tenantById, tenantBySlug, ownerByEmail] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: DEMO_TENANT_ID }, select: { slug: true } }),
    prisma.tenant.findUnique({ where: { slug: DEMO_TENANT_SLUG }, select: { id: true } }),
    prisma.user.findUnique({ where: { tenantId_email: { tenantId: DEMO_TENANT_ID, email: ownerEmail } }, select: { id: true } }),
  ]);
  if (tenantById && tenantById.slug !== DEMO_TENANT_SLUG) {
    throw new Error(`Refusing to refresh demo tenant: ${DEMO_TENANT_ID} belongs to another slug.`);
  }
  if (tenantBySlug && tenantBySlug.id !== DEMO_TENANT_ID) {
    throw new Error(`Refusing to refresh demo tenant: ${DEMO_TENANT_SLUG} belongs to another tenant ID.`);
  }
  if (!ownerByEmail && !ownerPassword) {
    throw new Error("Set DEMO_OWNER_PASSWORD once to create the isolated demo Owner account.");
  }

  const [branchById, membershipsById, invoicesById, lineItemsById, expensesById, leadById, followUpById, activityById, checkInById] = await Promise.all([
    prisma.branch.findUnique({ where: { id: DEMO_BRANCH_ID }, select: { tenantId: true } }),
    prisma.membership.findMany({ where: { id: { in: ["demo_membership_renewal", "demo_membership_current", "demo_membership_due"] } }, select: { id: true, tenantId: true } }),
    prisma.invoice.findMany({ where: { id: { in: ["demo_invoice_paid", "demo_invoice_overdue"] } }, select: { id: true, tenantId: true } }),
    prisma.invoiceLineItem.findMany({ where: { id: { in: ["demo_invoice_paid_item", "demo_invoice_overdue_item"] } }, select: { id: true, tenantId: true } }),
    prisma.expense.findMany({ where: { id: { in: ["demo_expense_rent", "demo_expense_utilities", "demo_expense_marketing", "demo_expense_supplies_unpaid"] } }, select: { id: true, tenantId: true } }),
    prisma.lead.findUnique({ where: { id: "demo_lead_trial_followup" }, select: { tenantId: true } }),
    prisma.followUpTask.findUnique({ where: { id: "demo_followup_trial_conversion" }, select: { tenantId: true } }),
    prisma.leadActivity.findUnique({ where: { id: "demo_activity_trial_completed" }, select: { tenantId: true } }),
    prisma.checkIn.findUnique({ where: { id: "demo_qr_checkin_1001" }, select: { tenantId: true } }),
  ]);
  const ownership = [branchById, ...membershipsById, ...invoicesById, ...lineItemsById, ...expensesById, leadById, followUpById, activityById, checkInById];
  if (ownership.some((record) => record && record.tenantId !== DEMO_TENANT_ID)) {
    throw new Error("Refusing to refresh demo fixtures: a reserved demo record ID belongs to another tenant.");
  }

  const ownerPasswordHash = ownerPassword ? await hash(ownerPassword) : undefined;
  const today = startOfToday();

  await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.upsert({
      where: { id: DEMO_TENANT_ID },
      update: { name: "Gym Growth OS Demo Gym", status: "ACTIVE", subscriptionPlan: "DEMO" },
      create: {
        id: DEMO_TENANT_ID,
        name: "Gym Growth OS Demo Gym",
        slug: DEMO_TENANT_SLUG,
        status: "ACTIVE",
        subscriptionPlan: "DEMO",
        currency: "INR",
        timezone: "Asia/Kolkata",
      },
    });
    const branch = await tx.branch.upsert({
      where: { id: DEMO_BRANCH_ID },
      update: { tenantId: tenant.id, name: "Demo Central", code: "DEMO", address: "Demo location, Bengaluru", isActive: true },
      create: { id: DEMO_BRANCH_ID, tenantId: tenant.id, name: "Demo Central", code: "DEMO", address: "Demo location, Bengaluru" },
    });

    const roles = new Map<string, string>();
    for (const [name, permissions] of Object.entries(ROLE_PERMISSIONS)) {
      const role = await tx.role.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name } },
        update: { permissions },
        create: { tenantId: tenant.id, name, permissions },
      });
      roles.set(name, role.id);
    }

    const owner = await tx.user.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email: ownerEmail } },
      update: {
        name: "Demo Gym Owner",
        status: "ACTIVE",
        ...(ownerPasswordHash ? { passwordHash: ownerPasswordHash } : {}),
      },
      create: {
        tenantId: tenant.id,
        email: ownerEmail,
        name: "Demo Gym Owner",
        status: "ACTIVE",
        passwordHash: ownerPasswordHash!,
      },
    });
    const ownerRoleId = roles.get(RoleName.OWNER);
    if (!ownerRoleId) throw new Error("Owner role was not configured in ROLE_PERMISSIONS.");
    await tx.userRole.upsert({
      where: { userId_roleId: { userId: owner.id, roleId: ownerRoleId } },
      update: {},
      create: { userId: owner.id, roleId: ownerRoleId },
    });
    await tx.userBranch.upsert({
      where: { userId_branchId: { userId: owner.id, branchId: branch.id } },
      update: {},
      create: { userId: owner.id, branchId: branch.id },
    });

    const planRows = [
      { id: "demo_plan_monthly", name: "Demo Monthly", description: "Synthetic demo plan", durationDays: 30, priceMinor: 49900, taxRateBps: 1800 },
      { id: "demo_plan_quarterly", name: "Demo Quarterly", description: "Synthetic demo plan", durationDays: 90, priceMinor: 129900, taxRateBps: 1800 },
      { id: "demo_plan_annual", name: "Demo Annual", description: "Synthetic demo plan", durationDays: 365, priceMinor: 399900, taxRateBps: 1800 },
    ];
    for (const plan of planRows) {
      await tx.membershipPlan.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: plan.name } },
        update: { name: plan.name, description: plan.description, durationDays: plan.durationDays, priceMinor: plan.priceMinor, taxRateBps: plan.taxRateBps, isActive: true },
        create: { ...plan, tenantId: tenant.id },
      });
    }
    const monthly = await tx.membershipPlan.findUniqueOrThrow({ where: { tenantId_name: { tenantId: tenant.id, name: "Demo Monthly" } } });
    const quarterly = await tx.membershipPlan.findUniqueOrThrow({ where: { tenantId_name: { tenantId: tenant.id, name: "Demo Quarterly" } } });
    const annual = await tx.membershipPlan.findUniqueOrThrow({ where: { tenantId_name: { tenantId: tenant.id, name: "Demo Annual" } } });

    const memberRows = [
      { id: "demo_member_renewal", memberNumber: "DEMO-1001", firstName: "Asha", lastName: "Demo", phone: "9000001001", email: "asha.demo@example.test", status: "ACTIVE" as const, joinedAt: daysFromNow(-170) },
      { id: "demo_member_current", memberNumber: "DEMO-1002", firstName: "Rohan", lastName: "Demo", phone: "9000001002", email: "rohan.demo@example.test", status: "ACTIVE" as const, joinedAt: daysFromNow(-80) },
      { id: "demo_member_due", memberNumber: "DEMO-1003", firstName: "Maya", lastName: "Demo", phone: "9000001003", email: "maya.demo@example.test", status: "ACTIVE" as const, joinedAt: daysFromNow(-130) },
    ];
    for (const member of memberRows) {
      await tx.member.upsert({
        where: { tenantId_memberNumber: { tenantId: tenant.id, memberNumber: member.memberNumber } },
        update: {
          tenantId: tenant.id, homeBranchId: branch.id, memberNumber: member.memberNumber,
          firstName: member.firstName, lastName: member.lastName, phone: member.phone,
          email: member.email, status: member.status, joinedAt: member.joinedAt,
          source: "SYNTHETIC_DEMO", archivedAt: null,
        },
        create: { ...member, tenantId: tenant.id, homeBranchId: branch.id, source: "SYNTHETIC_DEMO" },
      });
    }
    const renewalMember = await tx.member.findUniqueOrThrow({ where: { tenantId_memberNumber: { tenantId: tenant.id, memberNumber: "DEMO-1001" } } });
    const currentMember = await tx.member.findUniqueOrThrow({ where: { tenantId_memberNumber: { tenantId: tenant.id, memberNumber: "DEMO-1002" } } });
    const dueMember = await tx.member.findUniqueOrThrow({ where: { tenantId_memberNumber: { tenantId: tenant.id, memberNumber: "DEMO-1003" } } });

    const memberships = [
      { id: "demo_membership_renewal", memberId: renewalMember.id, planId: quarterly.id, startsAt: daysFromNow(-82), endsAt: daysFromNow(8), status: "ACTIVE" as const },
      { id: "demo_membership_current", memberId: currentMember.id, planId: annual.id, startsAt: daysFromNow(-80), endsAt: daysFromNow(285), status: "ACTIVE" as const },
      { id: "demo_membership_due", memberId: dueMember.id, planId: monthly.id, startsAt: daysFromNow(-45), endsAt: daysFromNow(-15), status: "EXPIRED" as const },
    ];
    for (const membership of memberships) {
      await tx.membership.upsert({ where: { id: membership.id }, update: { ...membership, tenantId: tenant.id }, create: { ...membership, tenantId: tenant.id } });
    }

    const invoices = [
      { id: "demo_invoice_paid", invoiceNumber: "DEMO-INV-1001", member: currentMember, membershipId: "demo_membership_current", amount: 153282, issuedAt: daysFromNow(-40), dueAt: daysFromNow(-40), status: "PAID" as const, paidMinor: 153282 },
      { id: "demo_invoice_overdue", invoiceNumber: "DEMO-INV-1002", member: dueMember, membershipId: null, amount: 58882, issuedAt: daysFromNow(-15), dueAt: daysFromNow(-10), status: "OPEN" as const, paidMinor: 0 },
    ];
    for (const invoice of invoices) {
      const subtotal = invoice.status === "PAID" ? 129900 : 49900;
      const tax = invoice.amount - subtotal;
      await tx.invoice.upsert({
        where: { id: invoice.id },
        update: {
          tenantId: tenant.id, branchId: branch.id, memberId: invoice.member.id,
          membershipId: invoice.membershipId, issuedByUserId: owner.id,
          invoiceNumber: invoice.invoiceNumber, issuedAt: invoice.issuedAt,
          subtotalMinor: subtotal, discountMinor: 0, taxMinor: tax, totalMinor: invoice.amount,
          paidMinor: invoice.paidMinor, dueAt: invoice.dueAt, status: invoice.status,
        },
        create: {
          id: invoice.id, tenantId: tenant.id, branchId: branch.id, memberId: invoice.member.id,
          membershipId: invoice.membershipId, issuedByUserId: owner.id,
          invoiceNumber: invoice.invoiceNumber, issuedAt: invoice.issuedAt,
          subtotalMinor: subtotal, discountMinor: 0, taxMinor: tax, totalMinor: invoice.amount,
          paidMinor: invoice.paidMinor, dueAt: invoice.dueAt, status: invoice.status,
        },
      });
      await tx.invoiceLineItem.upsert({
        where: { id: `${invoice.id}_item` },
        update: { tenantId: tenant.id, invoiceId: invoice.id, description: "Synthetic demo membership", quantity: 1, unitPriceMinor: subtotal, subtotalMinor: subtotal, taxRateBps: 1800, taxMinor: tax, totalMinor: invoice.amount },
        create: { id: `${invoice.id}_item`, tenantId: tenant.id, invoiceId: invoice.id, description: "Synthetic demo membership", quantity: 1, unitPriceMinor: subtotal, subtotalMinor: subtotal, taxRateBps: 1800, taxMinor: tax, totalMinor: invoice.amount },
      });
    }
    await tx.payment.upsert({
      where: { tenantId_idempotencyKey: { tenantId: tenant.id, idempotencyKey: "pilot-demo-payment-1001" } },
      update: {
        invoiceId: "demo_invoice_paid", recordedByUserId: owner.id, receiptNumber: "DEMO-RCP-1001",
        amountMinor: 153282, method: "UPI", status: "CAPTURED", provider: "DEMO",
        providerRef: "SYNTHETIC-DEMO-ONLY", note: "Synthetic fixture; no real funds were collected.", paidAt: daysFromNow(-7), reversedAt: null, reversalReason: null,
      },
      create: {
        tenantId: tenant.id, invoiceId: "demo_invoice_paid", recordedByUserId: owner.id,
        receiptNumber: "DEMO-RCP-1001", amountMinor: 153282, method: "UPI", status: "CAPTURED",
        provider: "DEMO", providerRef: "SYNTHETIC-DEMO-ONLY",
        note: "Synthetic fixture; no real funds were collected.", idempotencyKey: "pilot-demo-payment-1001", paidAt: daysFromNow(-7),
      },
    });

    const demoExpenses = [
      { id: "demo_expense_rent", category: "RENT" as const, description: "Demo studio rent", vendor: "Sample Properties", amountMinor: 50000, incurredAt: daysFromNow(-20), paidAt: daysFromNow(-18), paymentMethod: "BANK_TRANSFER" as const, status: "PAID" as const, dueAt: null },
      { id: "demo_expense_utilities", category: "UTILITIES" as const, description: "Electricity and water", vendor: "Sample Utilities", amountMinor: 25000, incurredAt: daysFromNow(-12), paidAt: daysFromNow(-10), paymentMethod: "UPI" as const, status: "PAID" as const, dueAt: null },
      { id: "demo_expense_marketing", category: "MARKETING" as const, description: "Local trial-class promotion", vendor: "Demo Media Studio", amountMinor: 20000, incurredAt: daysFromNow(-6), paidAt: daysFromNow(-5), paymentMethod: "CARD" as const, status: "PAID" as const, dueAt: null },
      { id: "demo_expense_supplies_unpaid", category: "SUPPLIES" as const, description: "Cleaning and front-desk supplies", vendor: "Sample Fitness Supplies", amountMinor: 30000, incurredAt: daysFromNow(-2), paidAt: null, paymentMethod: null, status: "UNPAID" as const, dueAt: daysFromNow(5) },
    ];
    for (const expense of demoExpenses) {
      await tx.expense.upsert({
        where: { id: expense.id },
        update: { tenantId: tenant.id, branchId: branch.id, ...expense, createdByUserId: owner.id, updatedByUserId: null, voidedByUserId: null, voidedAt: null, voidReason: null, note: "Synthetic demo fixture; not a real gym expense." },
        create: { tenantId: tenant.id, branchId: branch.id, ...expense, createdByUserId: owner.id, note: "Synthetic demo fixture; not a real gym expense." },
      });
    }

    const lead = await tx.lead.upsert({
      where: { id: "demo_lead_trial_followup" },
      update: {
        tenantId: tenant.id, branchId: branch.id, assignedToUserId: owner.id, createdByUserId: owner.id,
        convertedMemberId: null, firstName: "Nila", lastName: "Prospect", phone: "9000002001",
        email: "nila.prospect@example.test", source: "REFERRAL", sourceDetail: "Synthetic demo referral",
        stage: "TRIAL_COMPLETED", lossReason: null, convertedAt: null, archivedAt: null,
      },
      create: {
        id: "demo_lead_trial_followup", tenantId: tenant.id, branchId: branch.id,
        assignedToUserId: owner.id, createdByUserId: owner.id, firstName: "Nila", lastName: "Prospect",
        phone: "9000002001", email: "nila.prospect@example.test", source: "REFERRAL",
        sourceDetail: "Synthetic demo referral", stage: "TRIAL_COMPLETED",
      },
    });
    await tx.followUpTask.upsert({
      where: { id: "demo_followup_trial_conversion" },
      update: { tenantId: tenant.id, leadId: lead.id, assignedToUserId: owner.id, createdByUserId: owner.id, purpose: "Discuss membership options after trial", dueAt: daysFromNow(1), status: "OPEN", completedAt: null, cancelledAt: null, outcome: null },
      create: { id: "demo_followup_trial_conversion", tenantId: tenant.id, leadId: lead.id, assignedToUserId: owner.id, createdByUserId: owner.id, purpose: "Discuss membership options after trial", dueAt: daysFromNow(1), status: "OPEN" },
    });
    await tx.leadActivity.upsert({
      where: { id: "demo_activity_trial_completed" },
      update: { tenantId: tenant.id, leadId: lead.id, actorUserId: owner.id, type: "STAGE_CHANGED", summary: "Completed a synthetic trial visit", metadata: { demoFixture: true } },
      create: { id: "demo_activity_trial_completed", tenantId: tenant.id, leadId: lead.id, actorUserId: owner.id, type: "STAGE_CHANGED", summary: "Completed a synthetic trial visit", metadata: { demoFixture: true } },
    });

    await tx.checkIn.upsert({
      where: { id: "demo_qr_checkin_1001" },
      update: { tenantId: tenant.id, branchId: branch.id, memberId: renewalMember.id, membershipId: "demo_membership_renewal", checkedInByUserId: owner.id, source: "QR", checkedInAt: daysFromNow(-1) },
      create: { id: "demo_qr_checkin_1001", tenantId: tenant.id, branchId: branch.id, memberId: renewalMember.id, membershipId: "demo_membership_renewal", checkedInByUserId: owner.id, source: "QR", checkedInAt: daysFromNow(-1) },
    });

  });

  console.log(`Refreshed synthetic demo fixtures for ${DEMO_TENANT_SLUG}.`);
  console.log(`Demo login workspace: ${DEMO_TENANT_SLUG}; email: ${ownerEmail}`);
  console.log(`Fixture reference date: ${today.toISOString().slice(0, 10)}. No real payments or member contact details are present.`);
}

main().catch((error: unknown) => {
  console.error(error);
  throw error;
}).finally(async () => {
  await prisma.$disconnect();
});
