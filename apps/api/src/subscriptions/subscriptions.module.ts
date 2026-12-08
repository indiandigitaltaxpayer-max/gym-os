import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service";
import { SubscriptionsService } from "./subscriptions.service";
import { SubscriptionsController, PlatformSubscriptionsController, PlatformBillingSettingsController } from "./subscriptions.controller";
@Module({ controllers: [SubscriptionsController, PlatformSubscriptionsController, PlatformBillingSettingsController], providers: [PrismaService, SubscriptionsService] })
export class SubscriptionsModule {}
