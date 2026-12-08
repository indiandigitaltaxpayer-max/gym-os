import { ExpenseCategory, ExpenseStatus, PaymentStatus, RoleName } from "@gym/database";
import { ForbiddenException } from "@nestjs/common";
import type { AuthPrincipal } from "../auth/auth.types";
import { ExpensesService } from "./expenses.service";

const owner: AuthPrincipal = { userId: "owner", tenantId: "tenant-1", sessionId: "session", email: "owner@example.test", name: "Owner", roles: [RoleName.OWNER], permissions: ["finance.read", "expense.manage"], branchIds: ["branch-1"] };
const query = { from: "2026-10-01", to: "2026-10-31", page: 1, pageSize: 50 };

function prismaMock() {
  return {
    tenant: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Kolkata" }) },
    branch: { findFirst: jest.fn().mockResolvedValue({ id: "branch-1", timezone: "Asia/Kolkata" }) },
    payment: { aggregate: jest.fn().mockResolvedValue({ _sum: { amountMinor: 100000 } }), findMany: jest.fn().mockResolvedValue([{ paidAt: new Date("2026-10-05T05:00:00.000Z"), amountMinor: 100000 }]) },
    expense: {
      aggregate: jest.fn().mockResolvedValueOnce({ _sum: { amountMinor: 40000 } }).mockResolvedValueOnce({ _sum: { amountMinor: 12000 }, _count: { _all: 1 } }),
      groupBy: jest.fn().mockResolvedValue([{ category: ExpenseCategory.RENT, _sum: { amountMinor: 40000 } }]),
      findMany: jest.fn().mockResolvedValue([{ paidAt: new Date("2026-10-06T05:00:00.000Z"), amountMinor: 40000 }]),
    },
  };
}

describe("ExpensesService", () => {
  it("calculates cash estimate and margin, keeping unpaid expenses outside surplus", async () => {
    const prisma = prismaMock();
    const service = new ExpensesService(prisma as never);
    const result = await service.summary(owner, query);
    expect(result).toMatchObject({ basis: "CASH_ESTIMATE", collectedMinor: 100000, paidExpensesMinor: 40000, estimatedSurplusMinor: 60000, estimatedOperatingMarginPercent: 60, unpaidExpensesMinor: 12000, unpaidExpenseCount: 1, categoryTotals: { RENT: 40000 } });
    expect(prisma.payment.aggregate).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: PaymentStatus.CAPTURED, tenantId: owner.tenantId }) }));
  });

  it("returns a null margin when no payments were collected", async () => {
    const prisma = prismaMock();
    prisma.payment.aggregate.mockResolvedValue({ _sum: { amountMinor: null } });
    const result = await new ExpensesService(prisma as never).summary(owner, query);
    expect(result.estimatedOperatingMarginPercent).toBeNull();
  });

  it("rejects a branch outside a user's assigned branch scope", async () => {
    const prisma = prismaMock();
    prisma.branch.findFirst.mockResolvedValue({ id: "branch-2", timezone: "Asia/Kolkata" });
    const user = { ...owner, roles: [RoleName.ACCOUNTANT], branchIds: ["branch-1"] };
    await expect(new ExpensesService(prisma as never).summary(user, { ...query, branchId: "branch-2" })).rejects.toThrow(ForbiddenException);
    expect(prisma.payment.aggregate).not.toHaveBeenCalled();
  });

  it("marks an unpaid expense paid and writes an audit event", async () => {
    const current = { id: "expense-1", tenantId: owner.tenantId, branchId: "branch-1", status: ExpenseStatus.UNPAID, amountMinor: 2500 };
    const tx = { expense: { findFirst: jest.fn().mockResolvedValue(current), update: jest.fn().mockImplementation(({ data }) => ({ ...current, ...data })) }, auditEvent: { create: jest.fn() } };
    const prisma = { branch: { findFirst: jest.fn().mockResolvedValue({ id: "branch-1" }) }, $transaction: jest.fn((callback) => callback(tx)) };
    const result = await new ExpensesService(prisma as never).markPaid(owner, "expense-1", { paymentMethod: "CASH" });
    expect(result).toMatchObject({ status: ExpenseStatus.PAID, paymentMethod: "CASH" });
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ tenantId: owner.tenantId, entityType: "Expense" }) }));
  });

  it("prevents editing an expense after it has been paid", async () => {
    const current = { id: "expense-1", tenantId: owner.tenantId, branchId: "branch-1", status: ExpenseStatus.PAID };
    const tx = { expense: { findFirst: jest.fn().mockResolvedValue(current) } };
    const prisma = { branch: { findFirst: jest.fn().mockResolvedValue({ id: "branch-1" }) }, $transaction: jest.fn((callback) => callback(tx)) };
    await expect(new ExpensesService(prisma as never).update(owner, "expense-1", { branchId: "branch-1", category: ExpenseCategory.RENT, description: "Rent", amountMinor: 1000, incurredAt: "2026-10-01" })).rejects.toThrow("Only unpaid expenses can be edited");
  });

  it("requires a reason to void an expense", async () => {
    const service = new ExpensesService({} as never);
    await expect(service.void(owner, "expense-1", { reason: " " })).rejects.toThrow("A reason is required");
  });
});
