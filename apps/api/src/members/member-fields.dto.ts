import { MemberCustomFieldType } from "@gym/database";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateMemberFieldDto {
  @IsString() @MaxLength(80) label!: string;
  @IsEnum(MemberCustomFieldType) type!: MemberCustomFieldType;
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(80, { each: true }) options?: string[];
}

export class UpdateMemberFieldDto {
  @IsOptional() @IsString() @MaxLength(80) label?: string;
  @IsOptional() @IsEnum(MemberCustomFieldType) type?: MemberCustomFieldType;
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(80, { each: true }) options?: string[];
}

export class ReorderMemberFieldsDto {
  @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true }) ids!: string[];
}
