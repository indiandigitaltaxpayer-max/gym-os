import { Controller, ForbiddenException, Get, Headers, HttpCode, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { NotificationStatus } from "@gym/database";
import { Public } from "../common/public.decorator";
import { PrismaService } from "../common/prisma.service";
import { PILOT_TENANT_ID, pilotConfig, verifyWebhookBody } from "./whatsapp-pilot";

type Webhook = { object?: string; entry?: { id?: string; changes?: { field?: string; value?: { metadata?: { phone_number_id?: string }; statuses?: { id?: string; status?: string; recipient_id?: string; timestamp?: string; errors?: { code?: number }[] }[] } }[] }[] };

@Public()
@Controller("webhooks/whatsapp")
export class WhatsAppWebhookController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  verify(@Query("hub.mode") mode: string, @Query("hub.verify_token") token: string, @Query("hub.challenge") challenge: string, @Res() response: Response) {
    const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
    if (!expected || mode !== "subscribe" || token !== expected || typeof challenge !== "string") throw new ForbiddenException("Webhook verification failed");
    return response.type("text/plain").send(challenge);
  }

  @Post() @HttpCode(200)
  async receive(@Req() request: Request & { rawBody?: Buffer }, @Headers("x-hub-signature-256") signature?: string) {
    verifyWebhookBody(request.rawBody, signature);
    const body = JSON.parse(request.rawBody!.toString("utf8")) as Webhook;
    const config = pilotConfig();
    if (body.object !== "whatsapp_business_account" || !Array.isArray(body.entry)) return { received: true };
    for (const entry of body.entry) {
      if (!entry.id || !Array.isArray(entry.changes)) continue;
      for (const change of entry.changes) {
        const value = change.value;
        const phoneId = value?.metadata?.phone_number_id;
        if (change.field !== "messages" || !phoneId || !Array.isArray(value?.statuses)) continue;
        const connection = await this.prisma.gymWhatsAppConnection.findFirst({ where: { wabaId: entry.id, phoneNumberId: phoneId }, orderBy: { createdAt: "desc" }, select: { id: true, tenantId: true, appId: true, status: true } });
        const connected = connection?.status === "CONNECTED" && connection.appId === process.env.WHATSAPP_APP_ID?.trim();
        const demo = !connection && config.enabled && entry.id === config.accountId && phoneId === config.phoneId;
        if (!connected && !demo) continue;
        for (const status of value.statuses) {
          if (!status.id || !status.recipient_id) continue;
          const where = { tenantId: connected ? connection!.tenantId : PILOT_TENANT_ID, whatsappConnectionId: connected ? connection!.id : null, ...(demo ? { subjectType: { in: ["WhatsAppPilot", "WhatsAppReminder"] } } : {}), channel: "WHATSAPP" as const, provider: "meta-whatsapp", providerMessageId: status.id, recipientAddress: status.recipient_id };
          // Conditional updates make duplicate and out-of-order delivery callbacks harmless.
          if (status.status === "delivered" || status.status === "read") {
            await this.prisma.notificationEvent.updateMany({ where: { ...where, status: { in: [NotificationStatus.SENT, NotificationStatus.FAILED] } }, data: { status: NotificationStatus.DELIVERED, deliveredAt: new Date(), failedAt: null, errorCode: null, errorMessage: null, nextAttemptAt: null } });
          } else if (status.status === "failed") {
            const code = status.errors?.[0]?.code;
            await this.prisma.notificationEvent.updateMany({ where: { ...where, status: NotificationStatus.SENT }, data: { status: NotificationStatus.FAILED, failedAt: new Date(), errorCode: `WHATSAPP_${code ?? "DELIVERY_FAILED"}`, errorMessage: "Meta reported delivery failure. Check the recipient and Meta API Setup.", nextAttemptAt: null } });
          }
        }
      }
    }
    return { received: true };
  }
}
