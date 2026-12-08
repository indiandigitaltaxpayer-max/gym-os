import { Body, Controller, Get, Param, Post, Put } from "@nestjs/common";
import { IsIn, IsInt, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthPrincipal } from "../auth/auth.types";
import { CurrentPlatformAdmin } from "../platform/current-platform-admin.decorator";
import type { PlatformPrincipal } from "../platform/platform.types";
import { PlatformRoute } from "../platform/platform-route.decorator";
import { SavePlatformBillingDto } from "./platform-billing.dto";
import { BillingAccess } from "./subscription.decorator";
import { SubscriptionsService } from "./subscriptions.service";
class PlanDto { @IsIn(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]) plan!: string; @IsInt() @Min(1) revision!: number; }
class ExtensionDto { @IsInt() @Min(1) @Max(365) days!: number; @IsString() @Matches(/\S/) @MaxLength(500) reason!: string; }
@BillingAccess()
@Controller("subscription")
export class SubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}
  @Get() summary(@CurrentUser() user: AuthPrincipal) { return this.service.summary(user.tenantId); }
  @Post("payment") payment(@CurrentUser() user: AuthPrincipal, @Body() dto: PlanDto) { return this.service.payment(user, dto.plan, dto.revision); }
}
@PlatformRoute()
@Controller("platform/tenants/:tenantId/subscription")
export class PlatformSubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}
  @Get() summary(@Param("tenantId") id: string) { return this.service.summary(id); }
  @Post("extension") extend(@CurrentPlatformAdmin() admin: PlatformPrincipal, @Param("tenantId") id: string, @Body() dto: ExtensionDto) { return this.service.extend(admin, id, dto.days, dto.reason); }
}

@PlatformRoute()
@Controller("platform/billing-settings")
export class PlatformBillingSettingsController {
  constructor(private readonly service: SubscriptionsService) {}
  @Get() get() { return this.service.billingSettings(); }
  @Put() save(@CurrentPlatformAdmin() admin: PlatformPrincipal, @Body() dto: SavePlatformBillingDto) { return this.service.saveBillingSettings(admin, dto); }
}
