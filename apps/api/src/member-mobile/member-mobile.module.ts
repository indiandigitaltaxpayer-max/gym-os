import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service";
import { PaymentsModule } from "../payments/payments.module";
import { MemberBillingController } from "./member-billing.controller";
import { MemberBillingService } from "./member-billing.service";
import { MemberMobileController } from "./member-mobile.controller";
import { MemberMobileService } from "./member-mobile.service";

@Module({
  imports: [PaymentsModule],
  controllers: [MemberMobileController, MemberBillingController],
  providers: [MemberMobileService, MemberBillingService, PrismaService],
})
export class MemberMobileModule {}
