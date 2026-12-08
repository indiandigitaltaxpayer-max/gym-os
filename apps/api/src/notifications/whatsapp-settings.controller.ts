import { Body, Controller, ForbiddenException, Get, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthPrincipal } from "../auth/auth.types";
import { PlatformRoute } from "../platform/platform-route.decorator";
import { WhatsAppConnectionsService } from "./whatsapp-connections.service";
import { ActivateWhatsAppDto, CompleteWhatsAppSignupDto } from "./whatsapp-settings.dto";

@Controller("whatsapp-settings")
export class WhatsAppSettingsController {
  constructor(private readonly service: WhatsAppConnectionsService) {}
  private origin(request: Request) {
    const allowed = new URL(process.env.WEB_ORIGIN ?? "http://localhost:3000").origin;
    if (request.header("origin") !== allowed) throw new ForbiddenException("Open WhatsApp settings from the application");
  }
  @Get() status(@CurrentUser() user: AuthPrincipal) { return this.service.status(user); }
  @Post("signup") begin(@CurrentUser() user: AuthPrincipal, @Req() request: Request) { this.origin(request); return this.service.begin(user); }
  @Post("complete") complete(@CurrentUser() user: AuthPrincipal, @Body() dto: CompleteWhatsAppSignupDto, @Req() request: Request) { this.origin(request); return this.service.complete(user, dto); }
  @Post("activate") activate(@CurrentUser() user: AuthPrincipal, @Body() dto: ActivateWhatsAppDto, @Req() request: Request) { this.origin(request); return this.service.activate(user, dto.pin); }
  @Post("check") check(@CurrentUser() user: AuthPrincipal, @Req() request: Request) { this.origin(request); return this.service.check(user); }
  @Post("disconnect") disconnect(@CurrentUser() user: AuthPrincipal, @Req() request: Request) { this.origin(request); return this.service.disconnect(user); }
}

@PlatformRoute()
@Controller("platform/tenants/:tenantId/whatsapp-readiness")
export class PlatformWhatsAppReadinessController {
  constructor(private readonly service: WhatsAppConnectionsService) {}
  @Get() status(@Param("tenantId") tenantId: string) { return this.service.readiness(tenantId); }
}
