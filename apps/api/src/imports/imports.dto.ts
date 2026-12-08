import { ArrayMaxSize, IsArray, IsNotEmpty, IsObject, IsString, MaxLength } from "class-validator";

export class PreviewImportDto {
  @IsString() @IsNotEmpty() @MaxLength(255) fileName!: string;
  @IsArray() @ArrayMaxSize(2000) @IsObject({ each: true }) rows!: Record<string, unknown>[];
}

export class ExecuteImportDto extends PreviewImportDto {
  @IsString() @IsNotEmpty() @MaxLength(80) idempotencyKey!: string;
}
