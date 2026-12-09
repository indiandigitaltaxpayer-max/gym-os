import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class CreateBranchDto {
  @IsString() @IsNotEmpty() name!: string;
  @IsString() @IsNotEmpty() code!: string;
  @IsOptional() @IsString() address?: string;
}

export class CreatePlanDto {
  @IsString() @IsNotEmpty() name!: string;
  @IsInt() @Min(1) durationDays!: number;
  @IsInt() @Min(0) priceMinor!: number;
  @IsOptional() @IsInt() @Min(0) taxRateBps?: number;
}

export class UpdateBrandingDto {
  @IsString() @IsNotEmpty() @MaxLength(80) brandName!: string;
  @IsString() @IsIn(["#D9F25F", "#70D6A5", "#68B7F8", "#FFB86B", "#C4A1FF", "#D41514", "#FFB000", "#1769AA"]) brandColor!: string;
  @IsOptional() @IsIn(["classic-red", "black-amber", "ocean-blue"]) brandTheme?: string;
  @IsOptional() @IsString() @MaxLength(350000) brandLogoDataUrl?: string | null;
}

