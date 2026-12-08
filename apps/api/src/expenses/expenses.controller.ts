import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import { Permission } from "@gym/database";
import type { Request, Response } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import { RequirePermissions } from "../auth/permissions.decorator";
import type { AuthPrincipal } from "../auth/auth.types";
import { CreateExpenseDto, ExpenseQueryDto, MarkExpensePaidDto, UpdateExpenseDto, VoidExpenseDto } from "./expenses.dto";
import { ExpensesService } from "./expenses.service";

@Controller()
export class ExpensesController {
  constructor(private readonly service: ExpensesService) {}

  @Get("finance/summary")
  @RequirePermissions(Permission.FINANCE_READ)
  summary(@CurrentUser() user: AuthPrincipal, @Query() query: ExpenseQueryDto) { return this.service.summary(user, query); }

  @Get("expenses")
  @RequirePermissions(Permission.FINANCE_READ)
  list(@CurrentUser() user: AuthPrincipal, @Query() query: ExpenseQueryDto) { return this.service.list(user, query); }

  @Get("expenses/export")
  @RequirePermissions(Permission.FINANCE_READ)
  async export(@CurrentUser() user: AuthPrincipal, @Query() query: ExpenseQueryDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.service.export(user, query);
    response.type("text/csv");
    response.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    return result.csv;
  }

  @Post("expenses")
  @RequirePermissions(Permission.EXPENSE_MANAGE)
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateExpenseDto, @Req() request: Request) { return this.service.create(user, dto, request.ip); }

  @Patch("expenses/:id")
  @RequirePermissions(Permission.EXPENSE_MANAGE)
  update(@CurrentUser() user: AuthPrincipal, @Param("id") id: string, @Body() dto: UpdateExpenseDto, @Req() request: Request) { return this.service.update(user, id, dto, request.ip); }

  @Post("expenses/:id/paid")
  @RequirePermissions(Permission.EXPENSE_MANAGE)
  markPaid(@CurrentUser() user: AuthPrincipal, @Param("id") id: string, @Body() dto: MarkExpensePaidDto, @Req() request: Request) { return this.service.markPaid(user, id, dto, request.ip); }

  @Post("expenses/:id/void")
  @RequirePermissions(Permission.EXPENSE_MANAGE)
  void(@CurrentUser() user: AuthPrincipal, @Param("id") id: string, @Body() dto: VoidExpenseDto, @Req() request: Request) { return this.service.void(user, id, dto, request.ip); }
}
