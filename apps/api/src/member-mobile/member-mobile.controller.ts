import { Body, Controller, Get, Header, Headers, HttpCode, Post, Query } from "@nestjs/common";
import { Public } from "../common/public.decorator";
import { MemberActivationDto, MemberLoginDto, MemberRefreshDto, MemberVisitsQueryDto } from "./member-mobile.dto";
import { MemberMobileService } from "./member-mobile.service";

@Public()
@Controller("member")
export class MemberMobileController {
  constructor(private readonly members: MemberMobileService) {}

  @Post("auth/activate") @Header("Cache-Control", "no-store")
  activate(@Body() input: MemberActivationDto) { return this.members.activate(input); }

  @Post("auth/login") @HttpCode(200) @Header("Cache-Control", "no-store")
  login(@Body() input: MemberLoginDto) { return this.members.login(input); }

  @Post("auth/refresh") @HttpCode(200) @Header("Cache-Control", "no-store")
  refresh(@Body() input: MemberRefreshDto) { return this.members.refresh(input.refreshToken); }

  @Get("me") @Header("Cache-Control", "no-store")
  me(@Headers("authorization") authorization?: string) { return this.members.me(authorization); }

  @Get("home") @Header("Cache-Control", "no-store")
  home(@Headers("authorization") authorization?: string) { return this.members.home(authorization); }

  @Get("visits") @Header("Cache-Control", "no-store")
  visits(@Query() query: MemberVisitsQueryDto, @Headers("authorization") authorization?: string) {
    return this.members.visits(query.before, authorization);
  }

  @Post("gym-pass") @HttpCode(200) @Header("Cache-Control", "no-store")
  gymPass(@Headers("authorization") authorization?: string) { return this.members.issueGymPass(authorization); }

  @Post("auth/logout") @HttpCode(204)
  logout(@Body() input: MemberRefreshDto) { return this.members.logout(input.refreshToken); }
}
