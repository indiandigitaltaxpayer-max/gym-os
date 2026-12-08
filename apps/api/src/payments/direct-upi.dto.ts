import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";

export class SaveDirectUpiDto {
  @IsInt() @Min(0) revision!: number;
  @IsString() @MaxLength(255) @Matches(/^[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9.-]+$/) upiId!: string;
  @IsString() @MaxLength(100) @Matches(/\S/) payeeName!: string;
  @IsBoolean() enabled!: boolean;
  @IsIn([true]) accountConfirmed!: boolean;
}
export class CreateDirectUpiDto {
  @IsInt() @Min(1) @Max(30) expiryDays = 7;
}
export class ConfirmDirectUpiDto {
  @IsInt() @Min(1) amountMinor!: number;
  @IsString() @MaxLength(120) @Matches(/^[A-Za-z0-9-]{6,120}$/) reference!: string;
  @IsString() @MaxLength(120) @Matches(/\S/) idempotencyKey!: string;
  @IsIn([true]) bankCreditVerified!: boolean;
  @IsOptional() @IsDateString() paidAt?: string;
  @IsOptional() @IsString() @MaxLength(400) note?: string;
}
