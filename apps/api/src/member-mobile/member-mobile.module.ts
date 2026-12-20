import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service";
import { MemberMobileController } from "./member-mobile.controller";
import { MemberMobileService } from "./member-mobile.service";

@Module({
  controllers: [MemberMobileController],
  providers: [MemberMobileService, PrismaService],
})
export class MemberMobileModule {}
