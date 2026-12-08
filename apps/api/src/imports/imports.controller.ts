import { Body, Controller, Get, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthPrincipal } from "../auth/auth.types";
import { ExecuteImportDto, PreviewImportDto } from "./imports.dto";
import { ImportsService } from "./imports.service";

@Controller("imports")
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get("history")
  history(@CurrentUser() principal: AuthPrincipal) { return this.imports.history(principal); }

  @Post(":kind/preview")
  preview(@CurrentUser() principal: AuthPrincipal, @Param("kind") kind: string, @Body() dto: PreviewImportDto) { return this.imports.preview(principal, kind, dto); }

  @Post(":kind/execute")
  execute(@CurrentUser() principal: AuthPrincipal, @Param("kind") kind: string, @Body() dto: ExecuteImportDto, @Req() request: Request) { return this.imports.execute(principal, kind, dto, request.ip); }
}
