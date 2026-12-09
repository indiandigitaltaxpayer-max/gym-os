import { validate } from "class-validator";
import { AuditAction, RoleName } from "@gym/database";
import { validateBrandLogo } from "./branding-logo";
import { SetupService } from "./setup.service";
import { UpdateBrandingDto } from "./setup.dto";
import type { AuthPrincipal } from "../auth/auth.types";
import { CreateExpenseDto } from "../expenses/expenses.dto";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
const owner = { tenantId: "gym-a", userId: "owner-a", roles: [RoleName.OWNER], branchIds: [] } as unknown as AuthPrincipal;

describe("Gym branding", () => {
  it("accepts Vouchers as an expense category", async () => {
    const errors = await validate(Object.assign(new CreateExpenseDto(), { category: "VOUCHERS" }));
    expect(errors.some(error => error.property === "category")).toBe(false);
  });
  it("accepts small PNG logos and removal", () => {
    expect(validateBrandLogo(png)).toBe(png);
    expect(validateBrandLogo(null)).toBeNull();
    expect(validateBrandLogo(undefined)).toBeUndefined();
  });
  it.each(["https://example.test/logo.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64,YWJjZA==", "data:image/jpeg;base64,YWJjZA=="])("rejects remote, active or malformed images: %s", value => {
    expect(() => validateBrandLogo(value)).toThrow();
  });
  it("rejects oversized dimensions and payloads", () => {
    const bytes = Buffer.from(png.split(",")[1]!, "base64"); bytes.writeUInt32BE(3000, 16);
    expect(() => validateBrandLogo(`data:image/png;base64,${bytes.toString("base64")}`)).toThrow();
    expect(() => validateBrandLogo(`data:image/png;base64,${Buffer.alloc(256 * 1024 + 1).toString("base64")}`)).toThrow();
  });
  it("restricts changes to the authenticated gym Owner", async () => {
    const prisma = { $transaction: jest.fn() };
    await expect(new SetupService(prisma as never).updateBranding({ ...owner, roles: [RoleName.MANAGER] }, { brandName: "Gym", brandColor: "#D41514" })).rejects.toThrow("Only a gym Owner");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it("saves only the session tenant and omits logo contents from the audit", async () => {
    const tx = { tenant: { update: jest.fn().mockResolvedValue({ name: "Gym", brandName: "Gym A", brandColor: "#FFB000", brandTheme: "black-amber", brandLogoDataUrl: png }) }, auditEvent: { create: jest.fn() } };
    const prisma = { $transaction: jest.fn(async callback => callback(tx)) };
    await new SetupService(prisma as never).updateBranding(owner, { brandName: "Gym A", brandColor: "#FFB000", brandTheme: "black-amber", brandLogoDataUrl: png });
    expect(tx.tenant.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "gym-a" }, data: expect.objectContaining({ brandTheme: "black-amber", brandLogoDataUrl: png }) }));
    const audit = tx.auditEvent.create.mock.calls[0]![0].data;
    expect(audit).toMatchObject({ tenantId: "gym-a", action: AuditAction.UPDATE_GYM_BRANDING, metadata: { hasLogo: true } });
    expect(JSON.stringify(audit)).not.toContain(png);
  });
  it("rejects unsupported themes and accepts logo removal", async () => {
    expect(await validate(Object.assign(new UpdateBrandingDto(), { brandName: "Gym", brandColor: "#1769AA", brandTheme: "ocean-blue", brandLogoDataUrl: null }))).toHaveLength(0);
    expect((await validate(Object.assign(new UpdateBrandingDto(), { brandName: "Gym", brandColor: "#1769AA", brandTheme: "unknown" }))).some(error => error.property === "brandTheme")).toBe(true);
  });
});
