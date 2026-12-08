import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";

export class BillingPlanDto {
  @IsIn(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]) code!: string;
  @IsString() @Matches(/\S/) @MaxLength(80) name!: string;
  @IsInt() @Min(1) @Max(100000000) subtotalMinor!: number;
  @IsBoolean() isActive!: boolean;
}
export class SavePlatformBillingDto {
  @IsInt() @Min(1) revision!: number;
  @IsInt() @Min(0) @Max(10000) taxRateBps!: number;
  @IsArray() @ArrayMinSize(4) @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => BillingPlanDto) plans!: BillingPlanDto[];
}
