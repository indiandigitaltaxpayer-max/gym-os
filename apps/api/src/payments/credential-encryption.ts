import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function credentialKey() {
  const raw = process.env.PAYMENT_CREDENTIALS_KEY ?? "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32 || key.toString("base64") !== raw) throw new Error("PAYMENT_CREDENTIALS_KEY must be a base64-encoded 32-byte key");
  return key;
}
export function encryptCredential(value: string, binding: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", credentialKey(), iv);
  cipher.setAAD(Buffer.from(binding));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
export function decryptCredential(value: string, binding: string) {
  const [version, iv, tag, encrypted] = value.split(".");
  if (version !== "v1" || !iv || !tag || !encrypted) throw new Error("Invalid encrypted payment credential");
  const cipher = createDecipheriv("aes-256-gcm", credentialKey(), Buffer.from(iv, "base64"));
  cipher.setAAD(Buffer.from(binding)); cipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([cipher.update(Buffer.from(encrypted, "base64")), cipher.final()]).toString("utf8");
}
