import { IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { mobileTokenPattern } from "./member-mobile.tokens";

export class MemberLoginDto {
  @IsString() @MinLength(1) @MaxLength(100) workspace!: string;
  @IsString() @MinLength(1) @MaxLength(100) memberNumber!: string;
  @IsString() @MinLength(1) @MaxLength(128) password!: string;
}

export class MemberActivationDto {
  @IsString() @Matches(mobileTokenPattern) activationCode!: string;
  @IsString() @MinLength(12) @MaxLength(128) password!: string;
}

export class MemberRefreshDto {
  @IsString() @Matches(mobileTokenPattern) refreshToken!: string;
}

export class MemberVisitsQueryDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) before?: string;
}
