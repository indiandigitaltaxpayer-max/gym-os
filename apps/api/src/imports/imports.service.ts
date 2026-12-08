import { BadRequestException, ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { AuditAction, ImportKind, InvoiceStatus, MemberStatus, MembershipStatus, Prisma, RoleName } from "@gym/database";
import { createHash } from "node:crypto";
import type { AuthPrincipal } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import type { ExecuteImportDto, PreviewImportDto } from "./imports.dto";

type ImportDb = Prisma.TransactionClient;
type RowError = { row: number; field: string; message: string };
type Prepared = { rowHash: string; data: Record<string, any> };

const kinds: Record<string, ImportKind> = {
  plans: ImportKind.PLANS,
  members: ImportKind.MEMBERS,
  memberships: ImportKind.MEMBERSHIPS,
  dues: ImportKind.OPENING_DUES,
};

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService) {}

  async preview(principal: AuthPrincipal, kindName: string, dto: PreviewImportDto) {
    this.requireOwner(principal);
    const kind = this.kind(kindName);
    if (!dto.rows.length) throw new BadRequestException("The CSV file has no data rows");
    const result = await this.prepare(this.prisma, principal.tenantId, kind, dto.rows);
    return {
      fileName: dto.fileName,
      kind,
      totalRows: dto.rows.length,
      validRows: dto.rows.length - new Set(result.errors.map((error) => error.row)).size,
      errorCount: result.errors.length,
      errors: result.errors,
      sample: dto.rows.slice(0, 8),
      canImport: result.errors.length === 0,
    };
  }

  async execute(principal: AuthPrincipal, kindName: string, dto: ExecuteImportDto, ipAddress?: string) {
    this.requireOwner(principal);
    const kind = this.kind(kindName);
    if (!dto.rows.length) throw new BadRequestException("The CSV file has no data rows");
    const payloadHash = this.hash(JSON.stringify(dto.rows));
    const previous = await this.prisma.importBatch.findUnique({ where: { tenantId_idempotencyKey: { tenantId: principal.tenantId, idempotencyKey: dto.idempotencyKey } } });
    if (previous) {
      if (previous.payloadHash !== payloadHash || previous.kind !== kind) throw new ConflictException("This import confirmation key was already used for a different file");
      return { batch: previous, alreadyImported: true };
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const previousInTransaction = await tx.importBatch.findUnique({ where: { tenantId_idempotencyKey: { tenantId: principal.tenantId, idempotencyKey: dto.idempotencyKey } } });
        if (previousInTransaction) {
          if (previousInTransaction.payloadHash !== payloadHash || previousInTransaction.kind !== kind) throw new ConflictException("This import confirmation key was already used for a different file");
          return { batch: previousInTransaction, alreadyImported: true };
        }
        const prepared = await this.prepare(tx, principal.tenantId, kind, dto.rows);
        if (prepared.errors.length) throw new BadRequestException({ message: "Import validation failed. No records were changed.", errors: prepared.errors });
        const batch = await tx.importBatch.create({ data: { tenantId: principal.tenantId, createdByUserId: principal.userId, kind, sourceFileName: dto.fileName, totalRows: dto.rows.length, importedRows: dto.rows.length, idempotencyKey: dto.idempotencyKey, payloadHash } });
        const targets = await this.writeRows(tx, principal, kind, prepared.rows);
        await tx.importedRow.createMany({ data: prepared.rows.map((row, index) => ({ tenantId: principal.tenantId, batchId: batch.id, kind, rowHash: row.rowHash, targetType: targets[index].type, targetId: targets[index].id })) });
        await tx.auditEvent.create({ data: { tenantId: principal.tenantId, actorUserId: principal.userId, action: AuditAction.IMPORT, entityType: "ImportBatch", entityId: batch.id, ipAddress, metadata: { kind, sourceFileName: dto.fileName, totalRows: dto.rows.length, importedRows: targets.length } } });
        return { batch, alreadyImported: false };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("A matching record or import row already exists. Preview the file again to see duplicates.");
      throw error;
    }
  }

  history(principal: AuthPrincipal) {
    this.requireOwner(principal);
    return this.prisma.importBatch.findMany({ where: { tenantId: principal.tenantId }, select: { id: true, kind: true, sourceFileName: true, totalRows: true, importedRows: true, createdAt: true, createdBy: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  private async prepare(db: ImportDb | PrismaService, tenantId: string, kind: ImportKind, rows: Record<string, unknown>[]) {
    const errors: RowError[] = [];
    const prepared: Prepared[] = [];
    const seenKeys = new Set<string>();
    const [branches, plans, members, existingMemberships] = await Promise.all([
      db.branch.findMany({ where: { tenantId, isActive: true }, select: { id: true, code: true } }),
      db.membershipPlan.findMany({ where: { tenantId }, select: { id: true, name: true, durationDays: true, isActive: true } }),
      db.member.findMany({ where: { tenantId, archivedAt: null }, select: { id: true, memberNumber: true, status: true } }),
      db.membership.findMany({ where: { tenantId, status: { in: [MembershipStatus.ACTIVE, MembershipStatus.PENDING, MembershipStatus.FROZEN] } }, select: { memberId: true, startsAt: true, endsAt: true, status: true } }),
    ]);
    const branchByCode = new Map(branches.map((branch) => [branch.code.trim().toUpperCase(), branch]));
    const planByName = new Map(plans.map((plan) => [plan.name.trim().toLowerCase(), plan]));
    const memberByNumber = new Map(members.map((member) => [member.memberNumber.trim().toUpperCase(), member]));
    const existingHashes = new Set<string>();

    rows.forEach((raw, index) => {
      const line = index + 2;
      const value = (key: string) => typeof raw[key] === "string" ? (raw[key] as string).trim() : raw[key] == null ? "" : String(raw[key]).trim();
      const issue = (field: string, message: string) => errors.push({ row: line, field, message });
      let data: Record<string, any> = {};
      let rowKey = "";

      if (kind === ImportKind.PLANS) {
        const name = value("plan_name");
        const durationDays = this.integer(value("duration_days"));
        const priceMinor = this.money(value("price"));
        const taxRateBps = value("tax_rate_percent") ? this.percent(value("tax_rate_percent")) : 0;
        if (!name || name.length > 120) issue("plan_name", "Enter a plan name up to 120 characters.");
        if (!durationDays || durationDays < 1 || durationDays > 3650) issue("duration_days", "Duration must be between 1 and 3650 days.");
        if (priceMinor === null || priceMinor < 0) issue("price", "Enter a price with up to two decimal places.");
        if (taxRateBps === null || taxRateBps < 0 || taxRateBps > 10000) issue("tax_rate_percent", "Tax rate must be between 0 and 100 percent.");
        if (value("description").length > 500) issue("description", "Description must be 500 characters or fewer.");
        rowKey = `plan:${name.toLowerCase()}`;
        data.name = name; data.durationDays = durationDays; data.priceMinor = priceMinor; data.taxRateBps = taxRateBps; data.description = value("description") || null;
        if (planByName.has(name.toLowerCase())) issue("plan_name", "A plan with this name already exists.");
      } else if (kind === ImportKind.MEMBERS) {
        const memberNumber = value("member_number");
        const firstName = value("first_name"); const lastName = value("last_name"); const phone = value("phone");
        const email = value("email"); const branchCode = value("branch_code").toUpperCase();
        const gender = value("gender").toUpperCase(); const height = value("height_cm"); const weight = value("weight_kg");
        if (!memberNumber || memberNumber.length > 50) issue("member_number", "Member number is required and must be at most 50 characters.");
        if (!firstName || firstName.length > 100) issue("first_name", "First name is required and must be at most 100 characters.");
        if (!lastName || lastName.length > 100) issue("last_name", "Last name is required and must be at most 100 characters.");
        if (!/^[0-9+()\-\s]{7,20}$/.test(phone)) issue("phone", "Enter a phone number with 7 to 20 valid characters.");
        if (email && (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200)) issue("email", "Enter a valid email address up to 200 characters.");
        const branch = branchByCode.get(branchCode);
        if (!branch) issue("branch_code", "Branch code does not match an active branch.");
        if (gender && gender !== "M" && gender !== "F") issue("gender", "Gender must be M, F, or blank.");
        const heightCm = height ? this.integer(height) : null; const weightKg = weight ? Number(weight) : null;
        if (height && (heightCm === null || heightCm < 80 || heightCm > 250)) issue("height_cm", "Height must be an integer from 80 to 250 cm.");
        if (weight && (!Number.isFinite(weightKg) || weightKg! < 20 || weightKg! > 400 || !/^\d+(\.\d)?$/.test(weight))) issue("weight_kg", "Weight must be from 20 to 400 kg with at most one decimal place.");
        const dateOfBirth = value("date_of_birth"); const joinedAt = value("joined_at");
        if (dateOfBirth && !this.date(dateOfBirth)) issue("date_of_birth", "Use a valid YYYY-MM-DD date.");
        if (joinedAt && !this.date(joinedAt)) issue("joined_at", "Use a valid YYYY-MM-DD date.");
        for (const key of ["emergency_name", "address", "source"]) if (value(key).length > (key === "address" ? 500 : 100)) issue(key, "This field exceeds its allowed length.");
        const emergencyPhone = value("emergency_phone");
        if (emergencyPhone && !/^[0-9+()\-\s]{7,20}$/.test(emergencyPhone)) issue("emergency_phone", "Enter a valid phone number.");
        rowKey = `member:${memberNumber.toUpperCase()}`;
        data = { memberNumber, firstName, lastName, phone, email: email ? email.toLowerCase() : null, branchId: branch?.id, gender: gender || null, heightCm, weightKg, dateOfBirth: dateOfBirth ? this.date(dateOfBirth) : null, joinedAt: joinedAt ? this.date(joinedAt) : new Date(), emergencyName: value("emergency_name") || null, emergencyPhone: emergencyPhone || null, address: value("address") || null, source: value("source") || null };
        if (memberByNumber.has(memberNumber.toUpperCase())) issue("member_number", "This member number already exists in the gym.");
      } else if (kind === ImportKind.MEMBERSHIPS) {
        const memberNumber = value("member_number"); const planName = value("plan_name");
        const member = memberByNumber.get(memberNumber.toUpperCase()); const plan = planByName.get(planName.toLowerCase());
        const startsAt = this.date(value("starts_at")); const endDay = this.date(value("ends_at"));
        if (!memberNumber) issue("member_number", "Member number is required.");
        else if (!member) issue("member_number", "No existing, non-archived member matches this member number.");
        if (!planName) issue("plan_name", "Plan name is required.");
        else if (!plan || !plan.isActive) issue("plan_name", "No active membership plan matches this name.");
        if (!startsAt) issue("starts_at", "Use a valid YYYY-MM-DD date.");
        if (!endDay) issue("ends_at", "Use a valid YYYY-MM-DD date.");
        const endsAt = endDay ? new Date(endDay.getTime() + 24 * 60 * 60 * 1000 - 1) : null;
        if (startsAt && endsAt && startsAt > endsAt) issue("ends_at", "End date must be on or after start date.");
        const todayUtc = new Date(); todayUtc.setUTCHours(0, 0, 0, 0);
        if (endDay && endDay < todayUtc) issue("ends_at", "Only current or future memberships can be imported in this file.");
        const memberId = member?.id;
        const duplicateOverlap = memberId && startsAt && endsAt && (existingMemberships.some((item) => item.memberId === memberId && item.startsAt <= endsAt && item.endsAt >= startsAt) || prepared.some((item) => item.data.memberId === memberId && item.data.startsAt <= endsAt && item.data.endsAt >= startsAt));
        if (duplicateOverlap) issue("starts_at", "This membership overlaps an existing or earlier imported membership.");
        rowKey = `membership:${memberNumber.toUpperCase()}:${planName.toLowerCase()}:${value("starts_at")}:${value("ends_at")}`;
        data = { memberId, planId: plan?.id, memberNumber, startsAt, endsAt, status: startsAt && endsAt ? this.membershipStatus(startsAt, endsAt) : MembershipStatus.PENDING };
      } else {
        const memberNumber = value("member_number"); const member = memberByNumber.get(memberNumber.toUpperCase());
        const amountMinor = this.money(value("amount")); const dueAt = this.date(value("due_at")); const description = value("description");
        if (!memberNumber) issue("member_number", "Member number is required.");
        else if (!member) issue("member_number", "No existing, non-archived member matches this member number.");
        if (amountMinor === null || amountMinor <= 0) issue("amount", "Enter a positive amount with up to two decimal places.");
        if (!dueAt) issue("due_at", "Use a valid YYYY-MM-DD date.");
        if (!description || description.length > 240) issue("description", "Description is required and must be at most 240 characters.");
        rowKey = `due:${memberNumber.toUpperCase()}:${amountMinor}:${value("due_at")}:${description.toLowerCase()}`;
        data = { memberId: member?.id, memberNumber, amountMinor, dueAt, description };
      }

      if (!rowKey || rowKey.endsWith(":")) issue("row", "Could not create a stable duplicate-check key for this row.");
      const rowHash = this.hash(rowKey);
      if (seenKeys.has(rowHash)) issue("row", "Duplicate row in this file.");
      seenKeys.add(rowHash);
      prepared.push({ rowHash, data });
    });

    const knownHashes = prepared.map(({ rowHash }) => rowHash);
    if (knownHashes.length) {
      const imported = await db.importedRow.findMany({ where: { tenantId, kind, rowHash: { in: knownHashes } }, select: { rowHash: true } });
      existingHashes.clear(); imported.forEach((item) => existingHashes.add(item.rowHash));
      prepared.forEach((item, index) => { if (existingHashes.has(item.rowHash)) errors.push({ row: index + 2, field: "row", message: "This exact record was already imported. It will not be duplicated." }); });
    }
    return { rows: prepared, errors };
  }

  private async writeRows(tx: Prisma.TransactionClient, principal: AuthPrincipal, kind: ImportKind, rows: Prepared[]) {
    const targets: { type: string; id: string }[] = [];
    if (kind === ImportKind.PLANS) {
      for (const row of rows) {
        const created = await tx.membershipPlan.create({ data: { tenantId: principal.tenantId, name: row.data.name, description: row.data.description, durationDays: row.data.durationDays, priceMinor: row.data.priceMinor, taxRateBps: row.data.taxRateBps } });
        targets.push({ type: "MembershipPlan", id: created.id });
      }
      return targets;
    }
    if (kind === ImportKind.MEMBERS) {
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: principal.tenantId }, select: { slug: true } });
      const prefix = tenant.slug.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase().padEnd(3, "X");
      const generatedNumber = new RegExp(`^${prefix}-(\\d+)$`, "i");
      const highestImportedSequence = rows.reduce((highest, row) => {
        const match = generatedNumber.exec(row.data.memberNumber);
        const sequence = match ? Number(match[1]) : 0;
        return Number.isSafeInteger(sequence) ? Math.max(highest, sequence) : highest;
      }, 0);
      if (highestImportedSequence > 0) {
        await tx.tenant.updateMany({ where: { id: principal.tenantId, memberSequence: { lt: highestImportedSequence } }, data: { memberSequence: highestImportedSequence } });
      }
      for (const row of rows) {
        const created = await tx.member.create({ data: { tenantId: principal.tenantId, homeBranchId: row.data.branchId, memberNumber: row.data.memberNumber, firstName: row.data.firstName, lastName: row.data.lastName, phone: row.data.phone, email: row.data.email, gender: row.data.gender, heightCm: row.data.heightCm, weightKg: row.data.weightKg, dateOfBirth: row.data.dateOfBirth, joinedAt: row.data.joinedAt, emergencyName: row.data.emergencyName, emergencyPhone: row.data.emergencyPhone, address: row.data.address, source: row.data.source, status: MemberStatus.EXPIRED } });
        targets.push({ type: "Member", id: created.id });
      }
      return targets;
    }
    if (kind === ImportKind.MEMBERSHIPS) {
      for (const row of rows) {
        const created = await tx.membership.create({ data: { tenantId: principal.tenantId, memberId: row.data.memberId, planId: row.data.planId, startsAt: row.data.startsAt, endsAt: row.data.endsAt, status: row.data.status } });
        if (row.data.status === MembershipStatus.ACTIVE) await tx.member.update({ where: { id: row.data.memberId }, data: { status: MemberStatus.ACTIVE } });
        targets.push({ type: "Membership", id: created.id });
      }
      return targets;
    }

    const sequence = await tx.tenant.update({ where: { id: principal.tenantId }, data: { invoiceSequence: { increment: rows.length } }, select: { slug: true, invoiceSequence: true, currency: true } });
    const firstSequence = sequence.invoiceSequence - rows.length + 1;
    for (const [index, row] of rows.entries()) {
      const member = await tx.member.findFirstOrThrow({ where: { id: row.data.memberId, tenantId: principal.tenantId } });
      const prefix = sequence.slug.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase().padEnd(3, "X");
      const invoiceNumber = `${prefix}-INV-${String(firstSequence + index).padStart(6, "0")}`;
      const invoice = await tx.invoice.create({ data: { tenantId: principal.tenantId, branchId: member.homeBranchId, memberId: member.id, issuedByUserId: principal.userId, invoiceNumber, subtotalMinor: row.data.amountMinor, discountMinor: 0, taxMinor: 0, totalMinor: row.data.amountMinor, paidMinor: 0, dueAt: row.data.dueAt, status: InvoiceStatus.OPEN, lineItems: { create: { tenantId: principal.tenantId, description: row.data.description, quantity: 1, unitPriceMinor: row.data.amountMinor, subtotalMinor: row.data.amountMinor, taxRateBps: 0, taxMinor: 0, totalMinor: row.data.amountMinor } } } });
      targets.push({ type: "Invoice", id: invoice.id });
    }
    return targets;
  }

  private kind(name: string) { const kind = kinds[name]; if (!kind) throw new BadRequestException("Unknown import type"); return kind; }
  private requireOwner(principal: AuthPrincipal) { if (!principal.roles.includes(RoleName.OWNER)) throw new ForbiddenException("Only gym owners can import data"); }
  private hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
  private integer(value: string) { return /^\d+$/.test(value) ? Number(value) : null; }
  private money(value: string) { if (!/^\d+(\.\d{1,2})?$/.test(value)) return null; const minor = Math.round(Number(value) * 100); return Number.isSafeInteger(minor) && minor <= 2147483647 ? minor : null; }
  private percent(value: string) { return /^\d+(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : null; }
  private date(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null; const parsed = new Date(`${value}T00:00:00.000Z`); return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : parsed; }
  private membershipStatus(startsAt: Date, endsAt: Date) { const now = new Date(); return startsAt > now ? MembershipStatus.PENDING : endsAt < now ? MembershipStatus.EXPIRED : MembershipStatus.ACTIVE; }
}
