import { IsString, Matches, MaxLength, MinLength } from "class-validator";

export class CompleteWhatsAppSignupDto {
  @IsString() @MinLength(20) @MaxLength(200) state!: string;
  @IsString() @MinLength(1) @MaxLength(10000) code!: string;
  @IsString() @Matches(/^\d{1,40}$/) wabaId!: string;
  @IsString() @Matches(/^\d{1,40}$/) phoneNumberId!: string;
}
export class ActivateWhatsAppDto {
  @IsString() @Matches(/^\d{6}$/) pin!: string;
}
