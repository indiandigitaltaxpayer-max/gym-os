import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { MemberCustomFieldType } from "@gym/database";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import type { AuthPrincipal } from "../auth/auth.types";
import { CreateMemberFieldDto, ReorderMemberFieldsDto, UpdateMemberFieldDto } from "./member-fields.dto";
import { CreateMemberDto } from "./members.dto";
import { MemberFieldsService, validateCustomAnswers } from "./member-fields.service";
import { MembersService } from "./members.service";

const owner: AuthPrincipal = { userId: "owner", tenantId: "gym-a", sessionId: "s", email: "owner@example.com", name: "Owner", roles: ["Owner"], permissions: ["member.read", "member.write", "gym.configure"], branchIds: ["branch"] };
const staff = { ...owner, roles: ["Manager"] };
const definition = (type: MemberCustomFieldType, required = false) => ({ id: "field-a", label: "Goal", type, required, options: type === "DROPDOWN" ? ["Strength", "Fitness"] : [] });

describe("custom member answer validation", () => {
  it.each<[MemberCustomFieldType, unknown]>([["TEXT", "Strength"], ["LONG_TEXT", "A longer goal"], ["NUMBER", 12.5], ["DATE", "2026-12-09"], ["DROPDOWN", "Strength"], ["CHECKBOX", true]])("accepts %s", (type, value) => {
    expect(validateCustomAnswers([definition(type, true)], { "field-a": value }, true)).toEqual({ "field-a": value });
  });
  it.each<[MemberCustomFieldType, unknown]>([["TEXT", "x".repeat(201)], ["LONG_TEXT", {}], ["NUMBER", "12"], ["NUMBER", Infinity], ["NUMBER", 1e13], ["DATE", "2026-02-30"], ["DATE", "2026-12-09T00:00:00Z"], ["DROPDOWN", "Other"], ["CHECKBOX", "true"], ["CHECKBOX", false]])("rejects invalid %s answers", (type, value) => {
    expect(() => validateCustomAnswers([definition(type, true)], { "field-a": value }, true)).toThrow(BadRequestException);
  });
  it("requires fields on creation, allows omission on PATCH, and rejects explicitly clearing a required field", () => {
    const fields = [definition("TEXT", true)];
    expect(() => validateCustomAnswers(fields, {}, true)).toThrow(BadRequestException);
    expect(validateCustomAnswers(fields, {}, false)).toEqual({});
    expect(() => validateCustomAnswers(fields, { "field-a": " " }, false)).toThrow(BadRequestException);
  });
  it("allows optional clearing, false and zero without treating them as missing", () => {
    expect(validateCustomAnswers([definition("TEXT")], { "field-a": " " }, false)).toEqual({ "field-a": null });
    expect(validateCustomAnswers([definition("CHECKBOX")], { "field-a": false }, false)).toEqual({ "field-a": false });
    expect(validateCustomAnswers([definition("NUMBER", true)], { "field-a": 0 }, true)).toEqual({ "field-a": 0 });
  });
  it("rejects unknown, archived, cross-gym and prototype field IDs with keyed errors", () => {
    for (const id of ["other-gym-field", "archived", "__proto__"]) {
      try { validateCustomAnswers([], JSON.parse(`{"${id}":"test"}`), false); throw new Error("Expected rejection"); }
      catch (error) { expect(error).toBeInstanceOf(BadRequestException); expect((error as BadRequestException).getResponse()).toEqual(expect.objectContaining({ fieldErrors: expect.objectContaining({ [id]: expect.any(String) }) })); }
    }
  });
  it("bounds submitted answer counts", () => {
    expect(() => validateCustomAnswers([], Object.fromEntries(Array.from({ length: 21 }, (_, i) => [String(i), "value"])), false)).toThrow(BadRequestException);
  });
});

function fixture() {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    memberCustomField: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null), aggregate: jest.fn().mockResolvedValue({ _max: { position: null } }), create: jest.fn().mockResolvedValue({ ...definition("TEXT"), id: "field-a" }), update: jest.fn() },
    memberCustomFieldValue: { count: jest.fn().mockResolvedValue(0), deleteMany: jest.fn(), upsert: jest.fn() },
    auditEvent: { create: jest.fn() },
  };
  const prisma = { ...tx, $transaction: jest.fn(async (run: (client: typeof tx) => unknown) => run(tx)) };
  return { tx, prisma, service: new MemberFieldsService(prisma as never) };
}

describe("member field administration", () => {
  it("denies every definition mutation to a non-Owner even with gym.configure", async () => {
    const { service, prisma } = fixture();
    for (const operation of [() => service.create(staff, { label: "Goal", type: "TEXT" }), () => service.update(staff, "x", { label: "New" }), () => service.archive(staff, "x"), () => service.reorder(staff, [])]) await expect(operation()).rejects.toThrow(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    await expect(service.list(staff, true)).rejects.toThrow(ForbiddenException);
  });
  it("scopes staff definitions to the gym, excludes archived fields and omits answer counts", async () => {
    const { service, prisma } = fixture();
    await service.list(staff);
    expect(prisma.memberCustomField.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: "gym-a", archivedAt: null } }));
    expect(prisma.memberCustomField.findMany.mock.calls[0]?.[0]).not.toHaveProperty("include");
  });
  it("locks the gym before enforcing its 20 active field limit", async () => {
    const { service, tx } = fixture(); tx.memberCustomField.count.mockResolvedValue(20);
    await expect(service.create(owner, { label: "Goal", type: "TEXT" })).rejects.toThrow(BadRequestException);
    expect(tx.$queryRaw).toHaveBeenCalled(); expect(tx.memberCustomField.create).not.toHaveBeenCalled();
  });
  it("rejects duplicate labels, empty labels and ambiguous dropdown options", async () => {
    const { service, tx } = fixture();
    await expect(service.create(owner, { label: " ", type: "TEXT" })).rejects.toThrow(BadRequestException);
    await expect(service.create(owner, { label: "Goal", type: "DROPDOWN", options: ["Strength", "strength"] })).rejects.toThrow(BadRequestException);
    tx.memberCustomField.findFirst.mockResolvedValue({ id: "existing" } as never);
    await expect(service.create(owner, { label: " Goal ", type: "TEXT" })).rejects.toThrow(BadRequestException);
  });
  it("prevents cross-gym field access", async () => {
    const { service, tx } = fixture();
    await expect(service.update(owner, "foreign", { label: "Goal" })).rejects.toThrow(NotFoundException);
    expect(tx.memberCustomField.findFirst).toHaveBeenCalledWith({ where: { tenantId: "gym-a", id: "foreign" } });
  });
  it("preserves the ID on rename and audits metadata without member answers", async () => {
    const { service, tx } = fixture();
    tx.memberCustomField.findFirst.mockResolvedValueOnce({ ...definition("TEXT"), labelKey: "goal", archivedAt: null } as never);
    await service.update(owner, "field-a", plainToInstance(UpdateMemberFieldDto, { label: "Primary goal" }));
    expect(tx.memberCustomField.update).toHaveBeenCalledWith({ where: { id: "field-a" }, data: expect.objectContaining({ label: "Primary goal", labelKey: "primary goal" }) });
    expect(tx.auditEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tenantId: "gym-a", metadata: expect.objectContaining({ fields: expect.arrayContaining(["label"]) }) }) });
  });
  it("protects answered field types and dropdown options", async () => {
    const { service, tx } = fixture(); tx.memberCustomFieldValue.count.mockResolvedValue(1);
    tx.memberCustomField.findFirst.mockResolvedValueOnce({ ...definition("TEXT"), archivedAt: null } as never);
    await expect(service.update(owner, "field-a", { type: "NUMBER" })).rejects.toThrow("replacement");
    tx.memberCustomField.findFirst.mockResolvedValueOnce({ ...definition("DROPDOWN"), archivedAt: null } as never);
    await expect(service.update(owner, "field-a", { options: ["Fitness"] })).rejects.toThrow("Keep existing choices");
  });
  it("archives definitions without deleting historical answers", async () => {
    const { service, tx } = fixture();
    tx.memberCustomField.findFirst.mockResolvedValueOnce({ ...definition("TEXT"), archivedAt: null } as never);
    await service.archive(owner, "field-a");
    expect(tx.memberCustomField.update).toHaveBeenCalledWith({ where: { id: "field-a" }, data: { archivedAt: expect.any(Date) } });
    expect(tx.memberCustomFieldValue.deleteMany).not.toHaveBeenCalled();
  });
  it("rejects duplicate, partial or foreign reorder lists", async () => {
    const { service, tx } = fixture(); tx.memberCustomField.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }] as never);
    for (const ids of [["a"], ["a", "a"], ["a", "foreign"]]) await expect(service.reorder(owner, ids)).rejects.toThrow(BadRequestException);
  });
  it("validates before persisting answers and scopes every answer operation", async () => {
    const { service, tx } = fixture(); tx.memberCustomField.findMany.mockResolvedValue([definition("NUMBER")] as never);
    await expect(service.saveAnswers(tx as never, "gym-a", "member-a", { "field-a": "bad" }, false)).rejects.toThrow(BadRequestException);
    expect(tx.memberCustomFieldValue.upsert).not.toHaveBeenCalled();
    await service.saveAnswers(tx as never, "gym-a", "member-a", { "field-a": 0 }, false);
    expect(tx.memberCustomFieldValue.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId_memberId_fieldId: { tenantId: "gym-a", memberId: "member-a", fieldId: "field-a" } } }));
  });
});

describe("member form API DTOs", () => {
  it("rejects unsupported types, oversized options, invalid flags and non-object answers", async () => {
    for (const data of [{ label: "Goal", type: "FILE" }, { label: "Goal", type: "TEXT", required: "yes" }, { label: "Goal", type: "DROPDOWN", options: ["x".repeat(81)] }]) expect((await validate(plainToInstance(CreateMemberFieldDto, data))).length).toBeGreaterThan(0);
    expect((await validate(plainToInstance(UpdateMemberFieldDto, { type: "FILE" }))).length).toBeGreaterThan(0);
    expect((await validate(plainToInstance(ReorderMemberFieldsDto, { ids: ["a", "a"] }))).length).toBeGreaterThan(0);
    expect((await validate(plainToInstance(CreateMemberDto, { branchId: "b", firstName: "A", lastName: "B", phone: "9999999999", customFields: [] }))).length).toBeGreaterThan(0);
  });
});

describe("member save transactions", () => {
  it("writes member and custom answers inside the same transaction and fails if validation fails", async () => {
    const tx = { tenant: { update: jest.fn().mockResolvedValue({ slug: "gym", memberSequence: 1 }) }, member: { create: jest.fn().mockResolvedValue({ id: "member-a", memberNumber: "GYM-000001" }) }, auditEvent: { create: jest.fn() } };
    const prisma = { branch: { findFirst: jest.fn().mockResolvedValue({ id: "branch" }) }, member: { findMany: jest.fn().mockResolvedValue([]) }, $transaction: jest.fn(async (run: (client: typeof tx) => unknown) => run(tx)) };
    const fields = { lock: jest.fn(), saveAnswers: jest.fn().mockRejectedValue(new BadRequestException("Invalid custom answer")) };
    const service = new MembersService(prisma as never, fields as never);
    await expect(service.create(owner, { branchId: "branch", firstName: "A", lastName: "B", phone: "9999999999", customFields: { goal: "x" } })).rejects.toThrow(BadRequestException);
    expect(fields.saveAnswers).toHaveBeenCalledWith(tx, "gym-a", "member-a", { goal: "x" }, true);
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });
});
