import { Body, Controller, Get, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { Permission } from "@gym/database";
import type { Request } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import { RequirePermissions } from "../auth/permissions.decorator";
import type { AuthPrincipal } from "../auth/auth.types";
import { CreateMemberFieldDto, ReorderMemberFieldsDto, UpdateMemberFieldDto } from "./member-fields.dto";
import { MemberFieldsService } from "./member-fields.service";

@Controller("member-fields")
export class MemberFieldsController {
  constructor(private readonly service: MemberFieldsService) {}

  @Get() @RequirePermissions(Permission.MEMBER_READ)
  list(@CurrentUser() principal: AuthPrincipal, @Query("includeArchived") includeArchived?: string) {
    return this.service.list(principal, includeArchived === "true");
  }

  @Post() @RequirePermissions(Permission.GYM_CONFIG)
  create(@CurrentUser() principal: AuthPrincipal, @Body() dto: CreateMemberFieldDto, @Req() req: Request) {
    return this.service.create(principal, dto, req.ip);
  }

  @Patch("order") @RequirePermissions(Permission.GYM_CONFIG)
  reorder(@CurrentUser() principal: AuthPrincipal, @Body() dto: ReorderMemberFieldsDto, @Req() req: Request) {
    return this.service.reorder(principal, dto.ids, req.ip);
  }

  @Patch(":id") @RequirePermissions(Permission.GYM_CONFIG)
  update(@CurrentUser() principal: AuthPrincipal, @Param("id") id: string, @Body() dto: UpdateMemberFieldDto, @Req() req: Request) {
    return this.service.update(principal, id, dto, req.ip);
  }

  @Post(":id/archive") @RequirePermissions(Permission.GYM_CONFIG)
  archive(@CurrentUser() principal: AuthPrincipal, @Param("id") id: string, @Req() req: Request) {
    return this.service.archive(principal, id, req.ip);
  }
}
