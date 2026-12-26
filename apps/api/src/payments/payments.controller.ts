import { Body, Controller, Get, Header, Headers, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthPrincipal } from "../auth/auth.types";
import { Public } from "../common/public.decorator";
import { CurrentPlatformAdmin } from "../platform/current-platform-admin.decorator";
import { PlatformRoute } from "../platform/platform-route.decorator";
import type { PlatformPrincipal } from "../platform/platform.types";
import { CreateMemberPaymentLinkDto, CreatePlatformChargeDto, VerifyCheckoutDto } from "./payments.dto";
import { PaymentsService } from "./payments.service";

@Controller()
export class MemberPaymentLinksController {
  constructor(private readonly payments: PaymentsService) {}

  @Post("invoices/:invoiceId/payment-links")
  create(@CurrentUser() principal: AuthPrincipal, @Param("invoiceId") invoiceId: string, @Body() dto: CreateMemberPaymentLinkDto, @Req() request: Request) { return this.payments.createMemberLink(principal, invoiceId, dto, request.ip); }

  @Public() @Get("public/payment-links/:token")
  @Header("Cache-Control", "no-store")
  detail(@Param("token") token: string) { return this.payments.publicDetail(token); }

  @Public() @Post("public/payment-links/:token/checkout")
  @Header("Cache-Control", "no-store")
  checkout(@Param("token") token: string) { return this.payments.checkout(token); }

  @Public() @Post("public/payment-links/:token/verify")
  verify(@Param("token") token: string, @Body() dto: VerifyCheckoutDto) { return this.payments.verify(token, dto); }

  @Public() @Post("payments/razorpay/webhook")
  webhook(@Req() request: Request & { rawBody?: Buffer }, @Headers("x-razorpay-signature") signature?: string) {
    if (!request.rawBody) throw new Error("Raw webhook body is unavailable");
    return this.payments.webhook(request.rawBody, signature);
  }

  @Public() @Post("payments/razorpay/gym-webhook")
  gymWebhook(@Req() request: Request & { rawBody?: Buffer }, @Headers("x-razorpay-signature") signature?: string) {
    if (!request.rawBody) throw new Error("Raw webhook body is unavailable");
    return this.payments.gymWebhook(request.rawBody, signature);
  }
}

@PlatformRoute()
@Controller("platform/tenants/:tenantId/charges")
export class PlatformChargesController {
  constructor(private readonly payments: PaymentsService) {}

  @Get() list(@Param("tenantId") tenantId: string) { return this.payments.listPlatformCharges(tenantId); }
  @Post() create(@CurrentPlatformAdmin() principal: PlatformPrincipal, @Param("tenantId") tenantId: string, @Body() dto: CreatePlatformChargeDto, @Req() request: Request) { return this.payments.createPlatformCharge(principal, tenantId, dto, request.ip); }
}
