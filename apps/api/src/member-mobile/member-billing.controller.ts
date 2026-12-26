import { Body, Controller, Get, Header, Headers, HttpCode, Ip, Param, Post, Query } from "@nestjs/common";
import { IsIn } from "class-validator";
import { Public } from "../common/public.decorator";
import { checkoutMethods, MemberBillingService, type CheckoutMethod } from "./member-billing.service";
import { MemberPageQueryDto } from "./member-mobile.dto";

class MemberCheckoutDto {
  @IsIn(checkoutMethods) method!: CheckoutMethod;
}

@Public()
@Controller("member/billing")
export class MemberBillingController {
  constructor(private readonly billing: MemberBillingService) {}

  @Get("dues") @Header("Cache-Control", "no-store")
  dues(@Query() query: MemberPageQueryDto, @Headers("authorization") authorization?: string) {
    return this.billing.dues(query.before, authorization);
  }

  @Get("receipts") @Header("Cache-Control", "no-store")
  receipts(@Query() query: MemberPageQueryDto, @Headers("authorization") authorization?: string) {
    return this.billing.receipts(query.before, authorization);
  }

  @Get("receipts/:id") @Header("Cache-Control", "no-store")
  receipt(@Param("id") id: string, @Headers("authorization") authorization?: string) {
    return this.billing.receipt(id, authorization);
  }

  @Post("dues/:id/checkout") @HttpCode(200) @Header("Cache-Control", "no-store")
  checkout(@Param("id") id: string, @Body() input: MemberCheckoutDto, @Ip() ip: string, @Headers("authorization") authorization?: string) {
    return this.billing.checkout(id, input.method, authorization, ip);
  }
}
