import { createHash, randomBytes } from "node:crypto";

export const mobileTokenPattern = /^[0-9a-f]{64}$/;
export const gymPassPrefix = "gos-pass:";
export const gymPassLifetimeMs = 60_000;

export function newMobileToken() {
  return randomBytes(32).toString("hex");
}

export function mobileTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
