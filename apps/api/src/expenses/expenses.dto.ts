import { ExpenseCategory, PaymentMethod } from "@gym/database";
import { Type } from "class-transformer";
import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export class ExpenseQueryDto {
  @IsDateString() from!: string;
  @IsDateString() to!: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @IsEnum(ExpenseCategory) category?: ExpenseCategory;
  @IsOptional() @IsString() status?: string;
  @Type(() => Number) @IsInt() @Min(1) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 50;
}

export class CreateExpenseDto {
  @IsString() @IsNotEmpty() branchId!: string;
  @IsEnum(ExpenseCategory) category!: ExpenseCategory;
  @IsString() @IsNotEmpty() @MaxLength(160) description!: string;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
  @IsOptional() @IsString() @MaxLength(120) vendorReference?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000000000) amountMinor!: number;
  @IsDateString() incurredAt!: string;
  @IsOptional() @IsDateString() dueAt?: string;
}

export class UpdateExpenseDto extends CreateExpenseDto {}

export class MarkExpensePaidDto {
  @IsEnum(PaymentMethod) paymentMethod!: PaymentMethod;
  @IsOptional() @IsDateString() paidAt?: string;
}

export class VoidExpenseDto {
  @IsString() @MaxLength(500) reason!: string;
}
