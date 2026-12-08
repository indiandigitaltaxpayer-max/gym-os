import { BadRequestException, ConflictException, ForbiddenException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@gym/database";
import type { AuthPrincipal } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { decryptWhatsAppCredential, encryptWhatsAppCredential } from "./whatsapp-credential-encryption";
import { WhatsAppOnboardingClient, whatsAppPlatformReadiness } from "./whatsapp-onboarding.client";
import { PILOT_TENANT_ID, pilotConfig } from "./whatsapp-pilot";
import type { CompleteWhatsAppSignupDto } from "./whatsapp-settings.dto";

const activeStatuses = ["AUTHORIZED", "CONNECTED", "RECONNECT_REQUIRED"];
const safeSelect = { id: true, appId: true, wabaId: true, phoneNumberId: true, displayPhoneNumber: true, verifiedName: true, status: true, expiresAt: true, lastCheckedAt: true, disconnectedAt: true, createdAt: true } as const;
const binding = (row: { id: string; tenantId: string; appId: string; phoneNumberId: string }) => `${row.tenantId}:${row.id}:${row.appId}:${row.phoneNumberId}`;

@Injectable()
export class WhatsAppConnectionsService {
  constructor(private readonly prisma: PrismaService, private readonly meta: WhatsAppOnboardingClient) {}
  private owner(user: AuthPrincipal) { if (!user.roles.includes("Owner")) throw new ForbiddenException("Only a gym Owner can manage WhatsApp connections"); }
  async status(user: AuthPrincipal) { this.owner(user); return this.readiness(user.tenantId); }
  async readiness(tenantId: string) {
    const platform = whatsAppPlatformReadiness();
    const connection = await this.prisma.gymWhatsAppConnection.findFirst({ where: { tenantId }, orderBy: { createdAt: "desc" }, select: safeSelect });
    const stale = connection && activeStatuses.includes(connection.status) && (connection.appId !== process.env.WHATSAPP_APP_ID?.trim() || !!connection.expiresAt && connection.expiresAt <= new Date());
    return { platformReady: platform.ready, setupPending: platform.missing, status: stale ? "RECONNECT_REQUIRED" : connection?.status ?? "NOT_CONNECTED", connection, demoPilotAvailable: tenantId === PILOT_TENANT_ID && pilotConfig().ready };
  }
  async begin(user: AuthPrincipal) {
    this.owner(user);
    const config = this.meta.config();
    const state = randomBytes(32).toString("base64url");
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { whatsappConnectionRevision: true } });
    await this.prisma.gymWhatsAppSignupState.create({ data: { tenantId: user.tenantId, userId: user.userId, sessionId: user.sessionId, appId: config.appId, configId: config.configId, revision: tenant.whatsappConnectionRevision, stateHash: createHash("sha256").update(state).digest("hex"), expiresAt: new Date(Date.now() + 10 * 60000) } });
    return { ...config, state };
  }
  async complete(user: AuthPrincipal, dto: CompleteWhatsAppSignupDto) {
    this.owner(user);
    const config = this.meta.config();
    const stateHash = createHash("sha256").update(dto.state).digest("hex");
    const state = await this.prisma.gymWhatsAppSignupState.findUnique({ where: { stateHash } });
    const consumed = await this.prisma.gymWhatsAppSignupState.updateMany({ where: { stateHash, tenantId: user.tenantId, userId: user.userId, sessionId: user.sessionId, appId: config.appId, configId: config.configId, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (!state || consumed.count !== 1) throw new BadRequestException("WhatsApp authorization expired or was already used. Connect again.");
    if (user.tenantId !== PILOT_TENANT_ID && (dto.wabaId === process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || dto.phoneNumberId === process.env.WHATSAPP_PHONE_NUMBER_ID?.trim())) throw new BadRequestException("Use this gym's own WhatsApp account and phone number");
    const { token, expiresAt } = await this.meta.exchange(dto.code);
    if (expiresAt && expiresAt <= new Date()) throw new BadRequestException("Meta authorization has expired. Connect again.");
    const phone = await this.meta.phone(token, dto.wabaId, dto.phoneNumberId);
    const id = randomUUID();
    try {
      await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${user.tenantId} FOR UPDATE`;
        const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { whatsappConnectionRevision: true } });
        if (tenant.whatsappConnectionRevision !== state.revision) throw new ConflictException("WhatsApp settings changed during signup. Connect again.");
        const duplicate = await tx.gymWhatsAppConnection.findFirst({ where: { tenantId: { not: user.tenantId }, status: { in: activeStatuses }, OR: [{ wabaId: dto.wabaId }, { phoneNumberId: dto.phoneNumberId }] }, select: { id: true } });
        if (duplicate) throw new ConflictException("This WhatsApp account or number is already connected to another gym");
        const old = await tx.gymWhatsAppConnection.findMany({ where: { tenantId: user.tenantId, status: { in: activeStatuses } }, select: { id: true } });
        await tx.notificationEvent.updateMany({ where: { tenantId: user.tenantId, whatsappConnectionId: { in: old.map(row => row.id) }, status: { in: ["SCHEDULED", "QUEUED", "FAILED"] } }, data: { status: "CANCELLED", nextAttemptAt: null } });
        await tx.gymWhatsAppConnection.updateMany({ where: { tenantId: user.tenantId, status: { in: activeStatuses } }, data: { status: "DISCONNECTED", accessTokenEncrypted: null, disconnectedAt: new Date() } });
        await tx.gymWhatsAppConnection.create({ data: { id, tenantId: user.tenantId, appId: config.appId, wabaId: dto.wabaId, phoneNumberId: dto.phoneNumberId, displayPhoneNumber: phone.display_phone_number, verifiedName: phone.verified_name ?? "", status: "AUTHORIZED", accessTokenEncrypted: encryptWhatsAppCredential(token, binding({ id, tenantId: user.tenantId, appId: config.appId, phoneNumberId: dto.phoneNumberId })), expiresAt, lastCheckedAt: new Date() } });
        await tx.tenant.update({ where: { id: user.tenantId }, data: { whatsappConnectionRevision: { increment: 1 } } });
        await tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action: "UPDATE", entityType: "GymWhatsAppConnection", entityId: id, metadata: { event: "AUTHORIZED" } } });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("This WhatsApp account or number is already connected. Refresh settings.");
      throw error;
    }
    return this.status(user);
  }
  async credentials(tenantId: string, connectionId?: string, allowAuthorized = false) {
    const row = await this.prisma.gymWhatsAppConnection.findFirst({ where: { tenantId, ...(connectionId ? { id: connectionId } : {}), status: { in: allowAuthorized ? ["AUTHORIZED", "CONNECTED"] : ["CONNECTED"] } }, orderBy: { createdAt: "desc" } });
    if (!row || row.appId !== process.env.WHATSAPP_APP_ID?.trim() || !row.accessTokenEncrypted) throw new ServiceUnavailableException("This gym must connect or reconnect its own WhatsApp account");
    if (row.expiresAt && row.expiresAt <= new Date()) {
      await this.prisma.gymWhatsAppConnection.updateMany({ where: { id: row.id, tenantId, status: { in: ["AUTHORIZED", "CONNECTED"] } }, data: { status: "RECONNECT_REQUIRED" } });
      throw new ServiceUnavailableException("WhatsApp authorization expired. Reconnect WhatsApp.");
    }
    let token: string;
    try { token = decryptWhatsAppCredential(row.accessTokenEncrypted, binding(row)); }
    catch { throw new ServiceUnavailableException("WhatsApp secure storage is unavailable. Contact platform support."); }
    return { connectionId: row.id, tenantId: row.tenantId, wabaId: row.wabaId, phoneNumberId: row.phoneNumberId, status: row.status, token };
  }
  async check(user: AuthPrincipal) {
    this.owner(user);
    const context = await this.credentials(user.tenantId, undefined, true);
    try {
      const phone = await this.meta.phone(context.token, context.wabaId, context.phoneNumberId);
      await this.prisma.gymWhatsAppConnection.updateMany({ where: { id: context.connectionId, tenantId: user.tenantId, status: context.status }, data: { displayPhoneNumber: phone.display_phone_number, verifiedName: phone.verified_name ?? "", lastCheckedAt: new Date() } });
    } catch (error) {
      if (error instanceof ServiceUnavailableException) await this.prisma.gymWhatsAppConnection.updateMany({ where: { id: context.connectionId, tenantId: user.tenantId, status: context.status }, data: { status: "RECONNECT_REQUIRED" } });
      throw error;
    }
    return this.status(user);
  }
  async activate(user: AuthPrincipal, pin: string) {
    this.owner(user); this.meta.config();
    if (!/^\d{6}$/.test(pin)) throw new BadRequestException("Enter a six-digit WhatsApp PIN");
    const context = await this.credentials(user.tenantId, undefined, true);
    if (context.status === "CONNECTED") return this.status(user);
    await this.meta.phone(context.token, context.wabaId, context.phoneNumberId);
    await this.meta.subscribe(context.token, context.wabaId);
    await this.meta.register(context.token, context.phoneNumberId, pin);
    await this.prisma.$transaction(async tx => {
      const updated = await tx.gymWhatsAppConnection.updateMany({ where: { id: context.connectionId, tenantId: user.tenantId, status: "AUTHORIZED" }, data: { status: "CONNECTED", lastCheckedAt: new Date() } });
      if (!updated.count) throw new ConflictException("WhatsApp was disconnected during registration. Refresh settings.");
      await tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action: "UPDATE", entityType: "GymWhatsAppConnection", entityId: context.connectionId, metadata: { event: "CONNECTED" } } });
    });
    return this.status(user);
  }
  async disconnect(user: AuthPrincipal) {
    this.owner(user);
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${user.tenantId} FOR UPDATE`;
      await tx.tenant.update({ where: { id: user.tenantId }, data: { whatsappConnectionRevision: { increment: 1 } } });
      const rows = await tx.gymWhatsAppConnection.findMany({ where: { tenantId: user.tenantId, status: { in: activeStatuses } }, select: { id: true } });
      await tx.gymWhatsAppConnection.updateMany({ where: { tenantId: user.tenantId, status: { in: activeStatuses } }, data: { status: "DISCONNECTED", accessTokenEncrypted: null, disconnectedAt: new Date() } });
      await tx.notificationEvent.updateMany({ where: { tenantId: user.tenantId, whatsappConnectionId: { in: rows.map(row => row.id) }, status: { in: ["SCHEDULED", "QUEUED", "FAILED"] } }, data: { status: "CANCELLED", nextAttemptAt: null } });
      await tx.gymWhatsAppSignupState.updateMany({ where: { tenantId: user.tenantId, usedAt: null }, data: { usedAt: new Date() } });
      await tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action: "UPDATE", entityType: "GymWhatsAppConnection", entityId: user.tenantId, metadata: { event: "DISCONNECTED", count: rows.length } } });
    });
    return this.status(user);
  }
}
