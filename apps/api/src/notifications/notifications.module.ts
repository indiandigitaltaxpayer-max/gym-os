import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";
import { WhatsAppWebhookController } from "./whatsapp-webhook.controller";
import { WhatsAppSettingsController, PlatformWhatsAppReadinessController } from "./whatsapp-settings.controller";
import { WhatsAppConnectionsService } from "./whatsapp-connections.service";
import { WhatsAppOnboardingClient } from "./whatsapp-onboarding.client";

@Module({ controllers: [NotificationsController, WhatsAppWebhookController, WhatsAppSettingsController, PlatformWhatsAppReadinessController], providers: [NotificationsService, PrismaService, WhatsAppConnectionsService, WhatsAppOnboardingClient], exports: [NotificationsService, WhatsAppConnectionsService] })
export class NotificationsModule {}
