import "reflect-metadata";
import { BadRequestException, ValidationPipe } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateMemberDto, UpdateMemberDto } from "./members.dto";

describe("CreateMemberDto measurements", () => {
  const base = {
    branchId: "branch-1",
    firstName: "Asha",
    lastName: "Rao",
    phone: "+91 99999 00000",
  };

  it("accepts M/F gender and valid metric measurements", async () => {
    const dto = plainToInstance(CreateMemberDto, { ...base, gender: "F", heightCm: "165", weightKg: "58.5" });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toEqual(expect.objectContaining({ gender: "F", heightCm: 165, weightKg: 58.5 }));
  });

  it("rejects free-text gender and out-of-range measurements", async () => {
    const dto = plainToInstance(CreateMemberDto, { ...base, gender: "Female", heightCm: "20", weightKg: "900" });
    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(expect.arrayContaining(["gender", "heightCm", "weightKg"]));
  });
});

describe.each([CreateMemberDto, UpdateMemberDto])("member phone validation (%p)", (metatype) => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const base = { branchId: "branch-a", firstName: "Test", lastName: "Member", phone: "+91 98765 43210" };

  it.each(["phone", "emergencyPhone"])("returns a readable %s error without regex or internal field names", async (field) => {
    try {
      await pipe.transform({ ...base, [field]: "invalid-number" }, { type: "body", metatype });
      throw new Error("Expected validation failure");
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const body = (error as BadRequestException).getResponse() as { message: string[] };
      expect(body.message).toHaveLength(1);
      expect(body.message[0]).toContain(field === "phone" ? "Enter a valid phone number" : "Enter a valid emergency contact number");
      expect(body.message[0]).not.toMatch(/regular expression|emergencyPhone|\^|\$|\\d|\\s/);
    }
  });

  it("accepts formatted phone numbers and keeps a blank emergency number optional", async () => {
    const result = await pipe.transform({ ...base, emergencyPhone: " " }, { type: "body", metatype });
    expect(result.phone).toBe(base.phone);
    expect(result.emergencyPhone).toBeNull();
  });
});
