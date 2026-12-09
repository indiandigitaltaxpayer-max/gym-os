import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { AuditAction, MemberCustomFieldType, Prisma, RoleName } from "@gym/database";
import type { AuthPrincipal } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { CreateMemberFieldDto, UpdateMemberFieldDto } from "./member-fields.dto";

type Field = { id: string; label: string; type: MemberCustomFieldType; options: string[]; required: boolean };
export type CustomAnswers = Record<string, unknown>;

// Shared by create and update. Omitted answers on PATCH preserve existing records.
export function validateCustomAnswers(fields: Field[], answers: CustomAnswers | undefined, creating: boolean) {
  const submitted = answers ?? {};
  const errors: Record<string, string> = Object.create(null);
  const normalized: Record<string, string | number | boolean | null> = Object.create(null);
  if (Object.keys(submitted).length > 20) throw new BadRequestException("A maximum of 20 custom answers is allowed");
  const known = new Set(fields.map((field) => field.id));
  for (const id of Object.keys(submitted)) if (!known.has(id)) errors[id] = "This field is unavailable. Reload the form.";
  for (const field of fields) {
    const supplied = Object.prototype.hasOwnProperty.call(submitted, field.id);
    if (!creating && !supplied) continue;
    let value = submitted[field.id];
    if (typeof value === "string") value = value.trim();
    const empty = value === undefined || value === null || value === "";
    if (empty) {
      if (field.required) errors[field.id] = `${field.label} is required`;
      normalized[field.id] = null;
      continue;
    }
    let valid = false;
    switch (field.type) {
      case "TEXT": valid = typeof value === "string" && value.length <= 200; break;
      case "LONG_TEXT": valid = typeof value === "string" && value.length <= 2000; break;
      case "NUMBER": valid = typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1e12; break;
      case "DATE": valid = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value; break;
      case "DROPDOWN": valid = typeof value === "string" && field.options.includes(value); break;
      case "CHECKBOX": valid = typeof value === "boolean" && (!field.required || value === true); break;
    }
    if (!valid) errors[field.id] = field.type === "CHECKBOX" && field.required ? `${field.label} must be checked` : `Enter a valid answer for ${field.label}`;
    else normalized[field.id] = value as string | number | boolean;
  }
  if (Object.keys(errors).length) throw new BadRequestException({ message: "Check the additional information fields", fieldErrors: errors });
  return normalized;
}

@Injectable()
export class MemberFieldsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(principal: AuthPrincipal, includeArchived = false) {
    if (includeArchived) this.owner(principal);
    return this.prisma.memberCustomField.findMany({
      where: { tenantId: principal.tenantId, ...(includeArchived ? {} : { archivedAt: null }) },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      ...(principal.roles.includes(RoleName.OWNER) ? { include: { _count: { select: { values: true } } } } : {}),
    });
  }

  // Serialize definition changes and member answers per gym, including concurrent limit checks.
  async lock(tx: Prisma.TransactionClient, tenantId: string) {
    await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${tenantId} FOR UPDATE`;
  }

  async create(principal: AuthPrincipal, dto: CreateMemberFieldDto, ipAddress?: string) {
    this.owner(principal);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, principal.tenantId);
      if (await tx.memberCustomField.count({ where: { tenantId: principal.tenantId, archivedAt: null } }) >= 20) throw new BadRequestException("Archive a field before adding more. Up to 20 active fields are allowed.");
      const data = this.definition(dto);
      await this.uniqueLabel(tx, principal.tenantId, data.labelKey);
      const last = await tx.memberCustomField.aggregate({ where: { tenantId: principal.tenantId }, _max: { position: true } });
      const field = await tx.memberCustomField.create({ data: { tenantId: principal.tenantId, ...data, position: (last._max.position ?? -1) + 1 } });
      await this.audit(tx, principal, AuditAction.CREATE, field.id, { label: field.label, type: field.type }, ipAddress);
      return field;
    });
  }

  async update(principal: AuthPrincipal, id: string, dto: UpdateMemberFieldDto, ipAddress?: string) {
    this.owner(principal);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, principal.tenantId);
      const existing = await this.requireField(tx, principal.tenantId, id);
      if (existing.archivedAt) throw new BadRequestException("Archived fields cannot be edited");
      const data = this.definition({ label: dto.label ?? existing.label, type: dto.type ?? existing.type, required: dto.required ?? existing.required, options: dto.options ?? existing.options });
      await this.uniqueLabel(tx, principal.tenantId, data.labelKey, id);
      const hasValues = await tx.memberCustomFieldValue.count({ where: { tenantId: principal.tenantId, fieldId: id } });
      if (hasValues && data.type !== existing.type) throw new BadRequestException("This field has answers. Archive it and create a replacement to change its type.");
      if (hasValues && existing.options.some((option) => !data.options.includes(option))) throw new BadRequestException("This field has answers. Keep existing choices; you can add new choices or archive the field.");
      const field = await tx.memberCustomField.update({ where: { id }, data });
      await this.audit(tx, principal, AuditAction.UPDATE, id, { fields: Object.keys(dto) }, ipAddress);
      return field;
    });
  }

  async archive(principal: AuthPrincipal, id: string, ipAddress?: string) {
    this.owner(principal);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, principal.tenantId);
      const field = await this.requireField(tx, principal.tenantId, id);
      if (!field.archivedAt) {
        await tx.memberCustomField.update({ where: { id }, data: { archivedAt: new Date() } });
        await this.audit(tx, principal, AuditAction.ARCHIVE, id, {}, ipAddress);
      }
      return { success: true };
    });
  }

  async reorder(principal: AuthPrincipal, ids: string[], ipAddress?: string) {
    this.owner(principal);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, principal.tenantId);
      const active = await tx.memberCustomField.findMany({ where: { tenantId: principal.tenantId, archivedAt: null }, select: { id: true } });
      if (ids.length !== active.length || new Set(ids).size !== ids.length || active.some((field) => !ids.includes(field.id))) throw new BadRequestException("Reload the field list before reordering");
      for (const [position, id] of ids.entries()) await tx.memberCustomField.update({ where: { id }, data: { position } });
      await this.audit(tx, principal, AuditAction.UPDATE, principal.tenantId, { order: ids }, ipAddress);
      return { success: true };
    });
  }

  async saveAnswers(tx: Prisma.TransactionClient, tenantId: string, memberId: string, answers: CustomAnswers | undefined, creating: boolean) {
    const fields = await tx.memberCustomField.findMany({ where: { tenantId, archivedAt: null } });
    const normalized = validateCustomAnswers(fields, answers, creating);
    for (const [fieldId, value] of Object.entries(normalized)) {
      if (value === null) await tx.memberCustomFieldValue.deleteMany({ where: { tenantId, memberId, fieldId } });
      else await tx.memberCustomFieldValue.upsert({
        where: { tenantId_memberId_fieldId: { tenantId, memberId, fieldId } },
        create: { tenantId, memberId, fieldId, value }, update: { value },
      });
    }
  }

  private owner(principal: AuthPrincipal) {
    if (!principal.roles.includes(RoleName.OWNER)) throw new ForbiddenException("Only a gym Owner can manage member form fields");
  }

  private definition(dto: CreateMemberFieldDto) {
    if (typeof dto.label !== "string" || !dto.label.trim() || dto.label.trim().length > 80) throw new BadRequestException("Enter a field label up to 80 characters");
    if (!Object.values(MemberCustomFieldType).includes(dto.type)) throw new BadRequestException("Choose a supported field type");
    const options = dto.type === "DROPDOWN" ? (dto.options ?? []).map((value) => value.trim()) : [];
    if (dto.type === "DROPDOWN" && (!options.length || options.length > 30 || options.some((value) => !value || value.length > 80) || new Set(options.map((value) => value.toLowerCase())).size !== options.length)) throw new BadRequestException("Provide 1–30 distinct dropdown choices, up to 80 characters each");
    return { label: dto.label.trim(), labelKey: dto.label.trim().toLowerCase(), type: dto.type, options, required: dto.required ?? false };
  }

  private async uniqueLabel(tx: Prisma.TransactionClient, tenantId: string, labelKey: string, id?: string) {
    if (await tx.memberCustomField.findFirst({ where: { tenantId, labelKey, ...(id ? { id: { not: id } } : {}) } })) throw new BadRequestException("A field with this label already exists, including archived fields");
  }

  private async requireField(tx: Prisma.TransactionClient, tenantId: string, id: string) {
    const field = await tx.memberCustomField.findFirst({ where: { tenantId, id } });
    if (!field) throw new NotFoundException("Field not found");
    return field;
  }

  private audit(tx: Prisma.TransactionClient, principal: AuthPrincipal, action: AuditAction, id: string, metadata: Prisma.InputJsonObject, ipAddress?: string) {
    return tx.auditEvent.create({ data: { tenantId: principal.tenantId, actorUserId: principal.userId, entityType: "MemberCustomField", entityId: id, action, metadata, ipAddress } });
  }
}
