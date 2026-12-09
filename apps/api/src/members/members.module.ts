import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service";
import { MembersController } from "./members.controller";
import { MembersService } from "./members.service";
import { MemberFieldsService } from "./member-fields.service";
import { MemberFieldsController } from "./member-fields.controller";

@Module({
  controllers: [MembersController, MemberFieldsController],
  providers: [MembersService, MemberFieldsService, PrismaService],
})
export class MembersModule {}
