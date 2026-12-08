import { Body, Controller, Get, Header, Param, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import type { AuthPrincipal } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { RequirePermissions } from "../auth/permissions.decorator";
import { Public } from "../common/public.decorator";
import { BillingAccess } from "../subscriptions/subscription.decorator";
import { ConfirmDirectUpiDto, CreateDirectUpiDto, SaveDirectUpiDto } from "./direct-upi.dto";
import { DirectUpiService } from "./direct-upi.service";

@BillingAccess()
@Controller("payment-settings/upi")
export class DirectUpiSettingsController {
  constructor(private readonly service: DirectUpiService) {}
  @Get() settings(@CurrentUser() user: AuthPrincipal) { return this.service.settings(user); }
  @Put() save(@CurrentUser() user: AuthPrincipal, @Body() dto: SaveDirectUpiDto, @Req() req: Request) { return this.service.saveSettings(user, dto, req.ip); }
}
@Controller()
export class DirectUpiPaymentsController {
  constructor(private readonly service: DirectUpiService) {}
  @Post("invoices/:invoiceId/upi-requests") @RequirePermissions("payment.write")
  create(@CurrentUser() user: AuthPrincipal, @Param("invoiceId") id: string, @Body() dto: CreateDirectUpiDto, @Req() req: Request) { return this.service.create(user, id, dto, req.ip); }
  @Post("invoices/:invoiceId/upi-payment") @RequirePermissions("payment.write")
  confirm(@CurrentUser() user: AuthPrincipal, @Param("invoiceId") id: string, @Body() dto: ConfirmDirectUpiDto, @Req() req: Request) { return this.service.confirm(user, id, dto, req.ip); }
  @Public() @Get("public/upi-requests/:token")
  @Header("Cache-Control", "no-store")
  detail(@Param("token") token: string) { return this.service.detail(token); }
}
