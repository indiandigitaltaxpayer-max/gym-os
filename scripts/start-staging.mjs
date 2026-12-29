import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

function required(key) {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Configure ${key} in the staging service`);
  return value;
}
const webOrigin = new URL(required("WEB_ORIGIN"));
if (webOrigin.protocol !== "https:" || webOrigin.username || webOrigin.password || webOrigin.pathname !== "/" || webOrigin.search || webOrigin.hash) throw new Error("WEB_ORIGIN must be the HTTPS staging application origin");
for (const key of ["JWT_SECRET", "PLATFORM_JWT_SECRET"]) if (required(key).length < 32) throw new Error(`${key} must contain at least 32 characters`);
if (required("JWT_SECRET") === required("PLATFORM_JWT_SECRET")) throw new Error("Use separate gym and platform signing secrets");
if (required("PLATFORM_ADMIN_PASSWORD").length < 12) throw new Error("Use at least 12 characters for the staging admin password");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(required("PLATFORM_ADMIN_EMAIL"))) throw new Error("Configure a valid staging admin email");
required("DATABASE_URL");
if (process.env.WHATSAPP_PILOT_ENABLED === "true" || process.env.WHATSAPP_DEMO_REMINDERS_ENABLED === "true" || process.env.WHATSAPP_CUSTOMER_ONBOARDING_ENABLED === "true") throw new Error("Keep outbound WhatsApp and customer onboarding disabled for the initial staging deployment");

// Only this explicitly staging-only entrypoint provisions synthetic demo fixtures.
// No local database contents or credentials are copied into the hosted database.
const commands = [
  ["--filter", "@gym/database", "migrate:deploy"],
  ["--filter", "@gym/database", "bootstrap:platform"],
];
if (process.env.STAGING_DEMO_ENABLED === "true") {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(required("DEMO_OWNER_EMAIL"))) throw new Error("Configure a valid demo Owner email");
  if (required("DEMO_OWNER_PASSWORD").length < 12) throw new Error("Use at least 12 characters for the demo Owner password");
  if (required("DEMO_OWNER_PASSWORD") === required("PLATFORM_ADMIN_PASSWORD")) throw new Error("Use separate staging admin and demo Owner passwords");
  commands.push(["--filter", "@gym/database", "demo:refresh"]);
}
if (process.argv.includes("--check")) { console.log("Staging configuration validated; no commands executed."); process.exit(0); }

async function demoAlreadySeeded() {
  const { PrismaClient } = await import("../packages/database/dist/index.js");
  const prisma = new PrismaClient();
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug: "gymgrowthos-pilot-demo" },
      select: { id: true },
    });
    if (tenant && tenant.id !== "tenant_gymgrowthos_pilot_demo") throw new Error("The pilot demo workspace has an unexpected tenant ID.");
    return tenant !== null;
  } finally {
    await prisma.$disconnect();
  }
}

for (const args of commands) {
  const demoRefresh = args.at(-1) === "demo:refresh";
  const keepExistingDemo = demoRefresh && process.env.STAGING_DEMO_SEED_ONCE === "true" && await demoAlreadySeeded();
  if (keepExistingDemo) {
    console.log("Existing demo gym retained.");
  } else {
    const result = spawnSync("corepack", ["pnpm", ...args], { stdio: "inherit", env: process.env, shell: process.platform === "win32" });
    if (result.error) throw new Error("Could not start a staging setup command");
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
  if (demoRefresh) {
    const grant = spawnSync(process.execPath, ["scripts/staging-demo-access.cjs"], { stdio: "inherit", env: process.env });
    if (grant.status !== 0) process.exit(grant.status ?? 1);
  }
}
// Replace the setup wrapper so Render's SIGTERM reaches the API directly.
// Node 24 supports execve on the Linux staging runtime.
const entrypoint = resolve("apps/api/dist/main.js");
if (process.platform !== "win32") {
  process.execve(process.execPath, [process.execPath, entrypoint], process.env);
} else {
  const result = spawnSync(process.execPath, [entrypoint], { stdio: "inherit", env: process.env });
  process.exit(result.status ?? 1);
}
