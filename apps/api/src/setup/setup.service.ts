import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { AuditAction, RoleName } from "@gym/database";
import { PrismaService } from "../common/prisma.service";
import { CreateBranchDto, CreatePlanDto, UpdateBrandingDto } from "./setup.dto";
import type { AuthPrincipal } from "../auth/auth.types";
import { validateBrandLogo } from "./branding-logo";

@Injectable()
export class SetupService {
  constructor(private readonly prisma: PrismaService) {}

  async getSetup(principal: AuthPrincipal): Promise<unknown> {
    return this.prisma.tenant.findFirstOrThrow({
      where: { id: principal.tenantId },
      select: { id: true, name: true, brandName: true, brandColor: true, brandTheme: true, brandLogoDataUrl: true, slug: true, currency: true, branches: { where: principal.roles.includes(RoleName.OWNER) ? {} : { id: { in: principal.branchIds } } }, plans: true },
    });
  }

  async updateBranding(principal: AuthPrincipal, dto: UpdateBrandingDto): Promise<unknown> {
    if (!principal.roles.includes(RoleName.OWNER)) throw new ForbiddenException("Only a gym Owner can change workspace branding");
    const brandName = dto.brandName.trim();
    if (!brandName) throw new BadRequestException("Gym name cannot be empty");
    const brandLogoDataUrl = validateBrandLogo(dto.brandLogoDataUrl);
    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.update({ where: { id: principal.tenantId }, data: { brandName, brandColor: dto.brandColor, brandTheme: dto.brandTheme ?? undefined, brandLogoDataUrl } });
      await tx.auditEvent.create({ data: { tenantId: principal.tenantId, actorUserId: principal.userId, action: AuditAction.UPDATE_GYM_BRANDING, entityType: "Tenant", entityId: tenant.id, metadata: { brandName: tenant.brandName, brandColor: tenant.brandColor, brandTheme: tenant.brandTheme, hasLogo: !!tenant.brandLogoDataUrl } } });
      return { name: tenant.name, brandName: tenant.brandName, brandColor: tenant.brandColor, brandTheme: tenant.brandTheme, brandLogoDataUrl: tenant.brandLogoDataUrl };
    });
  }

  async createBranch(tenantId: string, dto: CreateBranchDto): Promise<unknown> {
    return this.prisma.branch.create({ data: { tenantId, ...dto } });
  }

  async createPlan(tenantId: string, dto: CreatePlanDto): Promise<unknown> {
    return this.prisma.membershipPlan.create({
      data: { tenantId, ...dto, taxRateBps: dto.taxRateBps ?? 0 },
    });
  }
}
