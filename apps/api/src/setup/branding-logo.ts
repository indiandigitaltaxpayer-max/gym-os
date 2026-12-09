import { BadRequestException } from "@nestjs/common";

// Raster images only: SVG and remote URLs are never accepted as gym logos.
export function validateBrandLogo(value: string | null | undefined) {
  if (value == null) return value;
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new BadRequestException("Upload a PNG or JPEG logo");
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > 256 * 1024 || bytes.toString("base64") !== match[2]) throw new BadRequestException("Logo must be no larger than 256 KB");
  let width = 0, height = 0;
  if (match[1] === "png" && bytes.length >= 45 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && bytes.toString("ascii",12,16) === "IHDR" && bytes.toString("ascii",bytes.length-8,bytes.length-4) === "IEND") {
    width = bytes.readUInt32BE(16); height = bytes.readUInt32BE(20);
  } else if (match[1] === "jpeg" && bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 255) break;
      const marker = bytes[offset + 1]!;
      const length = bytes.readUInt16BE(offset + 2);
      if (length < 2 || offset + 2 + length > bytes.length) break;
      if ([192,193,194].includes(marker) && length >= 8) {
        height = bytes.readUInt16BE(offset + 5); width = bytes.readUInt16BE(offset + 7); break;
      }
      if (marker === 218) break;
      offset += 2 + length;
    }
  }
  if (!width || !height || width > 2048 || height > 2048) throw new BadRequestException("Use a valid PNG or JPEG logo up to 2048 × 2048 pixels");
  return value;
}
