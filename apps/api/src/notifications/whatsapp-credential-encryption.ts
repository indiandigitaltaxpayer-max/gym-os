import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function whatsAppCredentialKey() {
  const raw = process.env.WHATSAPP_CREDENTIALS_KEY?.trim() ?? "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32 || key.toString("base64") !== raw) throw new Error("Configure a base64 32-byte WHATSAPP_CREDENTIALS_KEY");
  return key;
}
export function encryptWhatsAppCredential(token: string, binding: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", whatsAppCredentialKey(), iv);
  cipher.setAAD(Buffer.from(binding));
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
export function decryptWhatsAppCredential(value: string, binding: string) {
  const [version, iv, tag, encrypted] = value.split(".");
  if (version !== "v1" || !iv || !tag || !encrypted) throw new Error("Invalid WhatsApp credential");
  const cipher = createDecipheriv("aes-256-gcm", whatsAppCredentialKey(), Buffer.from(iv, "base64"));
  cipher.setAAD(Buffer.from(binding)); cipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([cipher.update(Buffer.from(encrypted, "base64")), cipher.final()]).toString("utf8");
}
