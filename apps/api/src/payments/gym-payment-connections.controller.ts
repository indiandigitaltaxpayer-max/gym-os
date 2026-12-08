import { Controller, Get, Param, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { AuthPrincipal } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { BillingAccess } from "../subscriptions/subscription.decorator";
import { PlatformRoute } from "../platform/platform-route.decorator";
import { GymPaymentConnectionsService } from "./gym-payment-connections.service";

@BillingAccess()
@Controller("payment-settings/razorpay")
export class GymPaymentConnectionsController {
  constructor(private readonly service: GymPaymentConnectionsService) {}
  @Get() status(@CurrentUser() user: AuthPrincipal) { return this.service.status(user); }
  @Post("authorize") authorize(@CurrentUser() user: AuthPrincipal) { return this.service.authorize(user); }
  @Post("check") check(@CurrentUser() user: AuthPrincipal) { return this.service.check(user); }
  @Post("disconnect") disconnect(@CurrentUser() user: AuthPrincipal) { return this.service.disconnect(user); }
  @Get("callback") async callback(@CurrentUser() user: AuthPrincipal, @Query("state") state: string, @Query("code") code: string | undefined, @Query("error") error: string | undefined, @Res() response: Response) {
    let result = "error";
    try { await this.service.callback(user, state, code, error); result = "connected"; } catch { /* No provider codes, tokens or error bodies in the redirect. */ }
    return response.redirect(303, `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/?view=payment-settings&connection=${result}`);
  }
}
@PlatformRoute()
@Controller("platform/tenants/:tenantId/payment-readiness")
export class PlatformPaymentReadinessController {
  constructor(private readonly service: GymPaymentConnectionsService) {}
  @Get() status(@Param("tenantId") tenantId: string) { return this.service.readiness(tenantId); }
}
