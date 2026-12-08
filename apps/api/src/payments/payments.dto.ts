import { Type } from "class-transformer";
import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class CreateMemberPaymentLinkDto {
  @IsOptional() @IsDateString() expiresAt?: string;
}

export class CreatePlatformChargeDto {
  @IsString() @IsNotEmpty() @MaxLength(240) description!: string;
  @Type(() => Number) @IsInt() @Min(100) amountMinor!: number;
  @IsOptional() @IsDateString() dueAt?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
}

export class VerifyCheckoutDto {
  @IsString() @IsNotEmpty() razorpayPaymentId!: string;
  @IsString() @IsNotEmpty() razorpayOrderId!: string;
  @IsString() @IsNotEmpty() razorpaySignature!: string;
}
