import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { AuditAction, ExpenseCategory, ExpenseStatus, PaymentStatus, Prisma, RoleName } from "@gym/database";
import type { AuthPrincipal } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import type { CreateExpenseDto, ExpenseQueryDto, MarkExpensePaidDto, UpdateExpenseDto, VoidExpenseDto } from "./expenses.dto";

type Scope = { start: Date; end: Date; timezone: string; branchId?: string; branchIds?: string[] };

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: AuthPrincipal, query: ExpenseQueryDto) {
    const scope = await this.scope(user, query);
    const paidAt = { gte: scope.start, lt: scope.end };
    const branchFilter = scope.branchId ? { branchId: scope.branchId } : scope.branchIds ? { branchId: { in: scope.branchIds } } : {};
    const paymentBranch = scope.branchId ? { branchId: scope.branchId } : scope.branchIds ? { branchId: { in: scope.branchIds } } : {};
    const [collections, expensesPaid, unpaid, categoryRows, payments, paidExpenseRows] = await Promise.all([
      this.prisma.payment.aggregate({ where: { tenantId: user.tenantId, status: PaymentStatus.CAPTURED, paidAt, invoice: paymentBranch }, _sum: { amountMinor: true } }),
      this.prisma.expense.aggregate({ where: { tenantId: user.tenantId, status: ExpenseStatus.PAID, paidAt, ...branchFilter }, _sum: { amountMinor: true } }),
      this.prisma.expense.aggregate({ where: { tenantId: user.tenantId, status: ExpenseStatus.UNPAID, incurredAt: paidAt, ...branchFilter }, _sum: { amountMinor: true }, _count: { _all: true } }),
      this.prisma.expense.groupBy({ by: ["category"], where: { tenantId: user.tenantId, status: ExpenseStatus.PAID, paidAt, ...branchFilter }, _sum: { amountMinor: true } }),
      this.prisma.payment.findMany({ where: { tenantId: user.tenantId, status: PaymentStatus.CAPTURED, paidAt, invoice: paymentBranch }, select: { paidAt: true, amountMinor: true } }),
      this.prisma.expense.findMany({ where: { tenantId: user.tenantId, status: ExpenseStatus.PAID, paidAt, ...branchFilter }, select: { paidAt: true, amountMinor: true } }),
    ]);
    const collectedMinor = collections._sum.amountMinor ?? 0;
    const paidExpensesMinor = expensesPaid._sum.amountMinor ?? 0;
    const estimatedSurplusMinor = collectedMinor - paidExpensesMinor;
    const categoryTotals = Object.fromEntries(Object.values(ExpenseCategory).map((category) => [category, categoryRows.find((row) => row.category === category)?._sum.amountMinor ?? 0]));
    return {
      range: { from: query.from, to: query.to, branchId: query.branchId ?? null, timezone: scope.timezone },
      basis: "CASH_ESTIMATE",
      collectedMinor,
      paidExpensesMinor,
      estimatedSurplusMinor,
      estimatedOperatingMarginPercent: collectedMinor === 0 ? null : Math.round((estimatedSurplusMinor / collectedMinor) * 1000) / 10,
      unpaidExpensesMinor: unpaid._sum.amountMinor ?? 0,
      unpaidExpenseCount: unpaid._count._all,
      categoryTotals,
      trend: this.trend(payments, paidExpenseRows, scope),
    };
  }

  async list(user: AuthPrincipal, query: ExpenseQueryDto) {
    const scope = await this.scope(user, query);
    const where: Prisma.ExpenseWhereInput = {
      tenantId: user.tenantId,
      incurredAt: { gte: scope.start, lt: scope.end },
      ...(scope.branchId ? { branchId: scope.branchId } : scope.branchIds ? { branchId: { in: scope.branchIds } } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: this.status(query.status) } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.expense.findMany({ where, orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize, include: { branch: { select: { name: true } }, createdBy: { select: { name: true } }, updatedBy: { select: { name: true } }, voidedBy: { select: { name: true } } } }),
      this.prisma.expense.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async create(user: AuthPrincipal, dto: CreateExpenseDto, ipAddress?: string) {
    await this.requireBranch(user, dto.branchId);
    this.validateDates(dto.incurredAt, dto.dueAt);
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({ data: { tenantId: user.tenantId, branchId: dto.branchId, category: dto.category, description: dto.description.trim(), vendor: dto.vendor?.trim() || null, vendorReference: dto.vendorReference?.trim() || null, note: dto.note?.trim() || null, amountMinor: dto.amountMinor, incurredAt: new Date(dto.incurredAt), dueAt: dto.dueAt ? new Date(dto.dueAt) : null, createdByUserId: user.userId } });
      await this.audit(tx, user, AuditAction.CREATE_EXPENSE, created.id, ipAddress, { category: created.category, amountMinor: created.amountMinor, branchId: created.branchId });
      return created;
    });
  }

  async update(user: AuthPrincipal, id: string, dto: UpdateExpenseDto, ipAddress?: string) {
    await this.requireBranch(user, dto.branchId);
    this.validateDates(dto.incurredAt, dto.dueAt);
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.expense.findFirst({ where: { id, tenantId: user.tenantId } });
      if (!current) throw new NotFoundException("Expense not found");
      this.requireBranch(user, current.branchId);
      if (current.status !== ExpenseStatus.UNPAID) throw new BadRequestException("Only unpaid expenses can be edited; void and re-enter a paid expense");
      const updated = await tx.expense.update({ where: { id }, data: { branchId: dto.branchId, category: dto.category, description: dto.description.trim(), vendor: dto.vendor?.trim() || null, vendorReference: dto.vendorReference?.trim() || null, note: dto.note?.trim() || null, amountMinor: dto.amountMinor, incurredAt: new Date(dto.incurredAt), dueAt: dto.dueAt ? new Date(dto.dueAt) : null, updatedByUserId: user.userId } });
      await this.audit(tx, user, AuditAction.UPDATE_EXPENSE, id, ipAddress, { before: this.snapshot(current), after: this.snapshot(updated) });
      return updated;
    });
  }

  async markPaid(user: AuthPrincipal, id: string, dto: MarkExpensePaidDto, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.expense.findFirst({ where: { id, tenantId: user.tenantId } });
      if (!current) throw new NotFoundException("Expense not found");
      this.requireBranch(user, current.branchId);
      if (current.status !== ExpenseStatus.UNPAID) throw new BadRequestException("Only unpaid expenses can be marked paid");
      const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
      if (paidAt > new Date()) throw new BadRequestException("Payment date cannot be in the future");
      const updated = await tx.expense.update({ where: { id }, data: { status: ExpenseStatus.PAID, paidAt, paymentMethod: dto.paymentMethod, updatedByUserId: user.userId } });
      await this.audit(tx, user, AuditAction.MARK_EXPENSE_PAID, id, ipAddress, { amountMinor: updated.amountMinor, paymentMethod: updated.paymentMethod, paidAt: updated.paidAt?.toISOString() });
      return updated;
    });
  }

  async void(user: AuthPrincipal, id: string, dto: VoidExpenseDto, ipAddress?: string) {
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException("A reason is required to void an expense");
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.expense.findFirst({ where: { id, tenantId: user.tenantId } });
      if (!current) throw new NotFoundException("Expense not found");
      this.requireBranch(user, current.branchId);
      if (current.status === ExpenseStatus.VOID) throw new BadRequestException("Expense is already void");
      const updated = await tx.expense.update({ where: { id }, data: { status: ExpenseStatus.VOID, voidedAt: new Date(), voidedByUserId: user.userId, voidReason: reason, updatedByUserId: user.userId } });
      await this.audit(tx, user, AuditAction.VOID_EXPENSE, id, ipAddress, { reason, previousStatus: current.status, amountMinor: current.amountMinor });
      return updated;
    });
  }

  async export(user: AuthPrincipal, query: ExpenseQueryDto) {
    const scope = await this.scope(user, query);
    const where: Prisma.ExpenseWhereInput = { tenantId: user.tenantId, incurredAt: { gte: scope.start, lt: scope.end }, ...(scope.branchId ? { branchId: scope.branchId } : scope.branchIds ? { branchId: { in: scope.branchIds } } : {}), ...(query.category ? { category: query.category } : {}), ...(query.status ? { status: this.status(query.status) } : {}) };
    const rows = await this.prisma.expense.findMany({ where, orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }], take: 10000, include: { branch: { select: { name: true } } } });
    const values: unknown[][] = [["Date", "Paid date", "Branch", "Category", "Description", "Vendor", "Reference", "Status", "Payment method", "Amount minor", "Note"], ...rows.map((item) => [item.incurredAt.toISOString(), item.paidAt?.toISOString() ?? "", item.branch.name, item.category, item.description, item.vendor, item.vendorReference, item.status, item.paymentMethod, item.amountMinor, item.note])];
    const csv = `\uFEFF${values.map((row) => row.map((value) => this.csv(value)).join(",")).join("\r\n")}`;
    return { filename: `expenses-${query.from}-to-${query.to}.csv`, csv };
  }

  private async scope(user: AuthPrincipal, query: ExpenseQueryDto): Promise<Scope> {
    const days = (Date.parse(query.to) - Date.parse(query.from)) / 86400000 + 1;
    if (days < 1 || days > 366) throw new BadRequestException("Choose a date range from 1 to 366 days");
    const tenant = await this.prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { timezone: true } });
    if (!tenant) throw new NotFoundException("Tenant not found");
    let timezone = tenant.timezone;
    if (query.branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: query.branchId, tenantId: user.tenantId }, select: { id: true, timezone: true } });
      if (!branch) throw new NotFoundException("Branch not found");
      await this.requireBranch(user, branch.id);
      timezone = branch.timezone;
    }
    return { start: this.zonedBoundary(query.from, timezone), end: this.zonedBoundary(this.nextDate(query.to), timezone), timezone, branchId: query.branchId, branchIds: user.roles.includes(RoleName.OWNER) ? undefined : user.branchIds };
  }

  private async requireBranch(user: AuthPrincipal, branchId: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, tenantId: user.tenantId }, select: { id: true } });
    if (!branch) throw new NotFoundException("Branch not found");
    if (!user.roles.includes(RoleName.OWNER) && !user.branchIds.includes(branchId)) throw new ForbiddenException("You do not have access to this branch");
  }

  private validateDates(incurredAt: string, dueAt?: string) {
    if (dueAt && new Date(dueAt) < new Date(incurredAt)) throw new BadRequestException("Due date cannot be before the expense date");
  }

  private status(value: string) {
    if (!Object.values(ExpenseStatus).includes(value as ExpenseStatus)) throw new BadRequestException("Invalid expense status");
    return value as ExpenseStatus;
  }

  private snapshot(value: { branchId: string; category: ExpenseCategory; description: string; amountMinor: number; incurredAt: Date; dueAt: Date | null; vendor: string | null; vendorReference: string | null; note: string | null }) {
    return { ...value, incurredAt: value.incurredAt.toISOString(), dueAt: value.dueAt?.toISOString() ?? null } as Prisma.InputJsonValue;
  }

  private trend(payments: { paidAt: Date; amountMinor: number }[], expenses: { paidAt: Date | null; amountMinor: number }[], scope: Scope) {
    const grouped = new Map<string, { collectedMinor: number; paidExpensesMinor: number }>();
    const keyFor = (value: Date) => {
      const date = this.localDate(value, scope.timezone);
      return { key: (scope.end.getTime() - scope.start.getTime()) / 86400000 > 62 ? date.slice(0, 7) : date, date };
    };
    for (const payment of payments) {
      const { key } = keyFor(payment.paidAt);
      const current = grouped.get(key) ?? { collectedMinor: 0, paidExpensesMinor: 0 };
      current.collectedMinor += payment.amountMinor;
      grouped.set(key, current);
    }
    for (const expense of expenses) if (expense.paidAt) {
      const { key } = keyFor(expense.paidAt);
      const current = grouped.get(key) ?? { collectedMinor: 0, paidExpensesMinor: 0 };
      current.paidExpensesMinor += expense.amountMinor;
      grouped.set(key, current);
    }
    return [...grouped].sort(([a], [b]) => a.localeCompare(b)).map(([label, values]) => ({ label, ...values, surplusMinor: values.collectedMinor - values.paidExpensesMinor }));
  }

  private localDate(date: Date, timezone: string) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  }

  private zonedBoundary(date: string, timezone: string) {
    const [year, month, day] = date.split("-").map(Number);
    const desired = Date.UTC(year, month - 1, day);
    let estimate = desired;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(estimate));
      const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0);
      estimate += desired - Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    }
    return new Date(estimate);
  }

  private nextDate(value: string) { const date = new Date(`${value}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().slice(0, 10); }
  private csv(value: unknown) { const text = value == null ? "" : String(value); return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; }
  private audit(tx: Prisma.TransactionClient, user: AuthPrincipal, action: AuditAction, id: string, ipAddress?: string, metadata?: Prisma.InputJsonValue) { return tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action, entityType: "Expense", entityId: id, ipAddress, metadata } }); }
}
