import { BadGatewayException, BadRequestException, ForbiddenException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AuthPrincipal } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { decryptCredential, encryptCredential } from "./credential-encryption";
import { RazorpayOAuthClient, type OAuthTokens } from "./razorpay-oauth.client";

@Injectable()
export class GymPaymentConnectionsService {
  constructor(private readonly prisma: PrismaService, private readonly oauth: RazorpayOAuthClient) {}
  private owner(user: AuthPrincipal) { if (!user.roles.includes("Owner")) throw new ForbiddenException("Only a gym Owner can manage payment connections"); }
  private binding(row: { tenantId: string; id: string; mode: string }) { return `${row.tenantId}:${row.id}:${row.mode}`; }
  private tokenData(tokens: OAuthTokens, binding: string) {
    return { publicToken: tokens.public_token, accessTokenEncrypted: encryptCredential(tokens.access_token, binding), refreshTokenEncrypted: encryptCredential(tokens.refresh_token, binding), expiresAt: new Date(Date.now() + Number(tokens.expires_in) * 1000), refreshExpiresAt: new Date(Date.now() + 180 * 86400000), tokenUpdatedAt: new Date() };
  }
  async status(user: AuthPrincipal) {
    this.owner(user);
    return this.readiness(user.tenantId);
  }
  async readiness(tenantId: string) {
    const mode = process.env.RAZORPAY_OAUTH_MODE === "live" ? "live" : "test";
    const row = await this.prisma.gymRazorpayConnection.findFirst({ where: { tenantId, mode }, orderBy: { createdAt: "desc" }, select: { merchantId: true, clientId: true, status: true, mode: true, expiresAt: true, refreshExpiresAt: true, lastCheckedAt: true, createdAt: true } });
    const platformReady = this.oauth.ready();
    const { clientId, ...safe } = row ?? { clientId: null };
    const usable = row?.status === "CONNECTED" && row.refreshExpiresAt > new Date() && clientId === process.env.RAZORPAY_OAUTH_CLIENT_ID;
    return { platformReady, mode, status: !platformReady ? "PLATFORM_SETUP_PENDING" : row?.status === "CONNECTED" && !usable ? "RECONNECT_REQUIRED" : row?.status ?? "NOT_CONNECTED", connection: row ? safe : null };
  }
  async authorize(user: AuthPrincipal) {
    this.owner(user);
    const config = this.oauth.config();
    const state = randomBytes(32).toString("base64url");
    await this.prisma.$transaction(async tx => {
      await tx.gymRazorpayOAuthState.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      await tx.gymRazorpayOAuthState.create({ data: { tenantId: user.tenantId, userId: user.userId, sessionId: user.sessionId, mode: config.mode, clientId: config.clientId, stateHash: createHash("sha256").update(state).digest("hex"), expiresAt: new Date(Date.now() + 10 * 60000) } });
    });
    const params = new URLSearchParams({ client_id: config.clientId, response_type: "code", redirect_uri: config.redirectUri, scope: "read_write", state });
    return { url: `https://auth.razorpay.com/authorize?${params}` };
  }
  async callback(user: AuthPrincipal, state: string, code?: string, error?: string) {
    this.owner(user);
    const config = this.oauth.config();
    if (!state || state.length > 200 || (code?.length ?? 0) > 10000) throw new BadRequestException("Invalid payment authorization");
    const consumed = await this.prisma.gymRazorpayOAuthState.updateMany({ where: { stateHash: createHash("sha256").update(state).digest("hex"), tenantId: user.tenantId, userId: user.userId, sessionId: user.sessionId, mode: config.mode, clientId: config.clientId, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (consumed.count !== 1) throw new BadRequestException("Payment authorization expired or already used. Connect again.");
    if (error || !code) throw new BadRequestException("Razorpay connection was not authorized");
    const tokens = await this.oauth.exchange(code);
    if (!tokens.razorpay_account_id?.match(/^acc_[A-Za-z0-9]+$/)) throw new BadGatewayException("Razorpay did not return a valid merchant account");
    const id = randomUUID();
    // Partial unique indexes also prevent the same account being connected to two gyms.
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${user.tenantId} FOR UPDATE`;
      const duplicate = await tx.gymRazorpayConnection.findFirst({ where: { merchantId: tokens.razorpay_account_id, mode: config.mode, status: "CONNECTED", tenantId: { not: user.tenantId } } });
      if (duplicate) throw new BadRequestException("This Razorpay account is already connected to another gym");
      const old = await tx.gymRazorpayConnection.findMany({ where: { tenantId: user.tenantId, mode: config.mode, status: { in: ["CONNECTED", "RECONNECT_REQUIRED"] } }, select: { id: true } });
      await tx.memberPaymentLink.updateMany({ where: { connectionId: { in: old.map(row => row.id) }, status: { not: "CAPTURED" }, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.gymRazorpayConnection.updateMany({ where: { tenantId: user.tenantId, mode: config.mode, status: { in: ["CONNECTED", "RECONNECT_REQUIRED"] } }, data: { status: "DISCONNECTED", accessTokenEncrypted: null, refreshTokenEncrypted: null } });
      await tx.gymRazorpayConnection.create({ data: { id, tenantId: user.tenantId, mode: config.mode, merchantId: tokens.razorpay_account_id!, clientId: config.clientId, status: "CONNECTED", ...this.tokenData(tokens, `${user.tenantId}:${id}:${config.mode}`) } });
      await tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action: "UPDATE", entityType: "GymPaymentConnection", entityId: id, metadata: { event: "CONNECTED", merchantId: tokens.razorpay_account_id!, mode: config.mode } } });
    });
    return { success: true };
  }
  async credentials(tenantId: string, connectionId?: string) {
    const config = this.oauth.config();
    const credentials = await this.prisma.$transaction(async tx => {
      const initial = await tx.gymRazorpayConnection.findFirst({ where: { ...(connectionId ? { id: connectionId } : {}), tenantId, mode: config.mode, status: "CONNECTED" }, orderBy: { createdAt: "desc" } });
      if (!initial) return null;
      await tx.$queryRaw`SELECT "id" FROM "GymRazorpayConnection" WHERE "id" = ${initial.id} FOR UPDATE`;
      let row = await tx.gymRazorpayConnection.findUniqueOrThrow({ where: { id: initial.id } });
      if (row.status !== "CONNECTED" || row.clientId !== config.clientId || !row.accessTokenEncrypted || !row.refreshTokenEncrypted) return null;
      if (row.refreshExpiresAt <= new Date()) { await tx.gymRazorpayConnection.update({ where: { id: row.id }, data: { status: "RECONNECT_REQUIRED" } }); return null; }
      if (row.expiresAt.getTime() < Date.now() + 60000 || row.tokenUpdatedAt.getTime() < Date.now() - 60 * 86400000) {
        const tokens = await this.oauth.refresh(decryptCredential(row.refreshTokenEncrypted, this.binding(row)));
        if (tokens.razorpay_account_id && tokens.razorpay_account_id !== row.merchantId) throw new BadGatewayException("Razorpay account changed during refresh. Reconnect your account.");
        row = await tx.gymRazorpayConnection.update({ where: { id: row.id }, data: this.tokenData(tokens, this.binding(row)) });
      }
      return { connectionId: row.id, accountId: row.merchantId, mode: row.mode, keyId: row.publicToken, bearer: decryptCredential(row.accessTokenEncrypted!, this.binding(row)), checkoutSecret: config.clientSecret };
    }, { timeout: 25000 });
    if (!credentials) throw new ServiceUnavailableException("This gym must connect or reconnect its Razorpay account before accepting online payments.");
    return credentials;
  }
  async check(user: AuthPrincipal) {
    this.owner(user);
    const context = await this.credentials(user.tenantId);
    await this.request(context, "/orders?count=1");
    await this.prisma.gymRazorpayConnection.update({ where: { id: context.connectionId }, data: { lastCheckedAt: new Date() } });
    return this.status(user);
  }
  async disconnect(user: AuthPrincipal) {
    this.owner(user);
    const config = this.oauth.config();
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${user.tenantId} FOR UPDATE`;
      let row = await tx.gymRazorpayConnection.findFirst({ where: { tenantId: user.tenantId, mode: config.mode, status: { in: ["CONNECTED", "RECONNECT_REQUIRED"] } }, orderBy: { createdAt: "desc" } });
      if (!row) return;
      await tx.$queryRaw`SELECT "id" FROM "GymRazorpayConnection" WHERE "id" = ${row.id} FOR UPDATE`;
      row = await tx.gymRazorpayConnection.findUniqueOrThrow({ where: { id: row.id } });
      if (row.accessTokenEncrypted && row.clientId === config.clientId) await this.oauth.revoke(decryptCredential(row.accessTokenEncrypted, this.binding(row)));
      await tx.gymRazorpayConnection.update({ where: { id: row.id }, data: { status: "DISCONNECTED", accessTokenEncrypted: null, refreshTokenEncrypted: null } });
      await tx.memberPaymentLink.updateMany({ where: { connectionId: row.id, status: { not: "CAPTURED" }, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditEvent.create({ data: { tenantId: user.tenantId, actorUserId: user.userId, action: "UPDATE", entityType: "GymPaymentConnection", entityId: row.id, metadata: { event: "DISCONNECTED", merchantId: row.merchantId, mode: row.mode } } });
    }, { timeout: 25000 });
    return this.status(user);
  }
  async request<T>(context: { connectionId: string; bearer: string }, path: string, body?: Record<string, unknown>): Promise<T> {
    let response: Response;
    try { response = await fetch(`https://api.razorpay.com/v1${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${context.bearer}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) }); }
    catch { throw new BadGatewayException("The gym payment provider is temporarily unavailable"); }
    if (response.status === 401) {
      await this.prisma.gymRazorpayConnection.update({ where: { id: context.connectionId }, data: { status: "RECONNECT_REQUIRED" } });
      throw new ServiceUnavailableException("The gym must reconnect its Razorpay account");
    }
    if (!response.ok) throw new BadGatewayException("Razorpay could not process this gym payment");
    try { return await response.json() as T; } catch { throw new BadGatewayException("Razorpay returned an invalid payment response"); }
  }
}
