import { BadRequestException, ForbiddenException, ServiceUnavailableException } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isReminderKey, REMINDER_TEMPLATES, type ReminderKey } from "./whatsapp-reminder-templates";

export const PILOT_TENANT_ID = "tenant_gymgrowthos_pilot_demo";
export const HELLO_WORLD_PREVIEW = "Meta hello_world test template (en_US)";

export function pilotConfig() {
  const env = process.env;
  const config = {
    enabled: env.WHATSAPP_PILOT_ENABLED === "true",
    token: env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "",
    version: env.WHATSAPP_GRAPH_API_VERSION?.trim() ?? "",
    phoneId: env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "",
    accountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() ?? "",
    recipients: (env.WHATSAPP_TEST_RECIPIENTS ?? "").split(",").map((value) => value.trim().replace(/^\+/, "")).filter(Boolean),
  };
  return { ...config, ready: config.enabled && !!config.token && /^v\d+\.\d+$/.test(config.version) && /^\d+$/.test(config.phoneId) && /^\d+$/.test(config.accountId) && config.recipients.length > 0 && config.recipients.every((phone) => /^[1-9]\d{7,14}$/.test(phone)) };
}

export function requirePilotRecipient(tenantId: string, address: string) {
  if (tenantId !== PILOT_TENANT_ID) throw new ForbiddenException("WhatsApp pilot is only available in the isolated demo gym");
  const config = pilotConfig();
  if (!config.ready) throw new ServiceUnavailableException("Configure the WhatsApp pilot in the server environment and restart the API");
  const phone = address.trim().replace(/^\+/, "");
  if (!/^[1-9]\d{7,14}$/.test(phone) || !config.recipients.includes(phone)) throw new BadRequestException("Use an allowed Meta test recipient with country code (digits only)");
  return { config, phone };
}

export async function reminderTemplateStatus(key: ReminderKey) {
  const config = pilotConfig();
  if (!config.ready) throw new ServiceUnavailableException("Configure the WhatsApp pilot first");
  const definition = REMINDER_TEMPLATES[key];
  const url = new URL(`https://graph.facebook.com/${config.version}/${config.accountId}/message_templates`);
  url.searchParams.set("name", definition.name);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${config.token}` }, signal: AbortSignal.timeout(15_000) });
  const body = await response.json().catch(() => ({})) as { data?: { name: string; language: string; status: string; category: string; components?: { type: string; text?: string }[] }[] };
  if (!response.ok) throw new ServiceUnavailableException("Could not check Meta template approval; check the token and permissions");
  const template = body.data?.find(item => item.name === definition.name && item.language === definition.language);
  const contentMatches = template?.components?.length === 1 && template.components[0].type === "BODY" && template.components[0].text === definition.body;
  return { key, name: definition.name, language: definition.language, body: definition.body, status: template?.status ?? "NOT_CREATED", category: template?.category ?? definition.category, contentMatches: !!contentMatches, ready: template?.status === "APPROVED" && !!contentMatches };
}

export async function sendPilotTemplate(tenantId: string, address: string, phoneId: string, accountId: string, reminder?: { key: string; parameters: string[] }) {
  const { config, phone } = requirePilotRecipient(tenantId, address);
  if (phoneId !== config.phoneId || accountId !== config.accountId) throw new BadRequestException("WhatsApp sender changed; create a new test");
  let template: { name: string; language: { code: string }; components?: { type: string; parameters: { type: string; text: string }[] }[] } = { name: "hello_world", language: { code: "en_US" } };
  if (reminder) {
    if (!isReminderKey(reminder.key)) throw new BadRequestException("Unsupported reminder template");
    const definition = REMINDER_TEMPLATES[reminder.key];
    if (!Array.isArray(reminder.parameters) || reminder.parameters.length !== definition.keys.length || reminder.parameters.some(value => typeof value !== "string" || !value.trim() || value.length > 200 || /[\r\n\t]/.test(value))) throw new BadRequestException("Invalid reminder parameters");
    const approval = await reminderTemplateStatus(reminder.key);
    if (!approval.ready) throw new BadRequestException("Reminder template must be approved in Meta with matching content before sending");
    template = { name: definition.name, language: { code: definition.language }, components: [{ type: "body", parameters: reminder.parameters.map(text => ({ type: "text", text })) }] };
  }
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/${config.version}/${config.phoneId}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template", template }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // A timeout can occur after Meta accepted the message. Never auto-retry it.
    throw Object.assign(new Error("WhatsApp request did not complete. Check the recipient before sending another test."), { code: "WHATSAPP_NETWORK_ERROR" });
  }
  const body = await response.json().catch(() => ({})) as { messages?: { id?: string }[]; error?: { code?: number } };
  if (!response.ok || !body.messages?.[0]?.id) {
    const code = body.error?.code;
    // Persist only a code, never the provider response or credentials.
    throw Object.assign(new Error(`Meta rejected the test${code ? ` (code ${code})` : ""}. Check API Setup, token expiry and the approved recipient.`), { code: `WHATSAPP_${code ?? response.status}` });
  }
  return { provider: "meta-whatsapp", providerMessageId: body.messages[0].id, delivered: false };
}

export function verifyWebhookBody(rawBody: Buffer | undefined, signature: string | undefined) {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!secret) throw new ServiceUnavailableException("WhatsApp webhook secret is not configured");
  if (!rawBody || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) throw new ForbiddenException("Invalid webhook signature");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))) throw new ForbiddenException("Invalid webhook signature");
}
