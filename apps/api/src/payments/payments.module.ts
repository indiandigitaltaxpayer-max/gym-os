import { BillingModule } from "../billing/billing.module";
import { DirectUpiService } from "./direct-upi.service";
import { DirectUpiSettingsController, DirectUpiPaymentsController } from "./direct-upi.controller";
import { GymPaymentConnectionsService } from "./gym-payment-connections.service";
import { RazorpayOAuthClient } from "./razorpay-oauth.client";
import { GymPaymentConnectionsController, PlatformPaymentReadinessController } from "./gym-payment-connections.controller";
import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service";
import { MemberPaymentLinksController, PlatformChargesController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { RazorpayService } from "./razorpay.service";

@Module({ imports: [BillingModule], controllers: [DirectUpiSettingsController, DirectUpiPaymentsController, MemberPaymentLinksController, PlatformChargesController, GymPaymentConnectionsController, PlatformPaymentReadinessController], providers: [DirectUpiService, PaymentsService, RazorpayService, PrismaService, GymPaymentConnectionsService, RazorpayOAuthClient], exports: [PaymentsService, DirectUpiService] })
export class PaymentsModule {}
