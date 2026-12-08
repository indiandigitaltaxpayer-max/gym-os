import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { whatsAppCredentialKey } from "./whatsapp-credential-encryption";

export function whatsAppPlatformReadiness() {
  const env = process.env;
  const missing: string[] = [];
  if (env.WHATSAPP_CUSTOMER_ONBOARDING_ENABLED !== "true") missing.push("Platform onboarding activation");
  if (!/^\d+$/.test(env.WHATSAPP_APP_ID?.trim() ?? "")) missing.push("Meta app configuration");
  if (!/^\d+$/.test(env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim() ?? "")) missing.push("Meta Embedded Signup configuration");
  if (!env.WHATSAPP_APP_SECRET?.trim()) missing.push("Meta app credentials");
  if (!/^v\d+\.\d+$/.test(env.WHATSAPP_GRAPH_API_VERSION?.trim() ?? "")) missing.push("Meta API configuration");
  if (!env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim()) missing.push("Webhook verification setup");
  try { whatsAppCredentialKey(); } catch { missing.push("Secure credential storage"); }
  for (const [value, label] of [[env.WEB_ORIGIN, "Secure application hosting"], [env.WHATSAPP_PLATFORM_WEBHOOK_URL, "Public HTTPS webhook"]]) {
    try { const url = new URL(value ?? ""); if (url.protocol !== "https:" || url.username || url.password || url.hostname === "localhost" || url.hostname === "127.0.0.1") missing.push(label!); }
    catch { missing.push(label!); }
  }
  return { ready: missing.length === 0, missing };
}

@Injectable()
export class WhatsAppOnboardingClient {
  config() {
    if (!whatsAppPlatformReadiness().ready) throw new ServiceUnavailableException("WhatsApp connections are awaiting platform setup. Contact support.");
    return { appId: process.env.WHATSAPP_APP_ID!.trim(), configId: process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID!.trim(), version: process.env.WHATSAPP_GRAPH_API_VERSION!.trim() };
  }
  async request<T>(path: string, token?: string, body?: Record<string, unknown>): Promise<T> {
    const version = process.env.WHATSAPP_GRAPH_API_VERSION?.trim();
    if (!/^v\d+\.\d+$/.test(version ?? "")) throw new ServiceUnavailableException("Meta API configuration is unavailable");
    let response: Response;
    try {
      response = await fetch(`https://graph.facebook.com/${version}/${path}`, { method: body ? "POST" : "GET", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
    } catch { throw new BadGatewayException("Meta is temporarily unavailable. Check connection status before trying again."); }
    const result = await response.json().catch(() => null) as (T & { error?: { code?: number } }) | null;
    if (!response.ok || !result || result.error) {
      if (response.status === 401 || result?.error?.code === 190) throw new ServiceUnavailableException({ message: "Meta authorization expired or was revoked. Reconnect WhatsApp.", code: "WHATSAPP_RECONNECT_REQUIRED" });
      throw new BadGatewayException("Meta could not complete the connection step. Retry or contact platform support.");
    }
    return result;
  }
  async exchange(code: string) {
    const config = this.config();
    const params = new URLSearchParams({ client_id: config.appId, client_secret: process.env.WHATSAPP_APP_SECRET!.trim(), code });
    const result = await this.request<{ access_token?: string; expires_in?: number }>(`oauth/access_token?${params}`);
    if (!result.access_token) throw new BadGatewayException("Meta did not return a connection token");
    // Confirm the code was issued by this app, and obtain authoritative expiry.
    const debugParams = new URLSearchParams({ input_token: result.access_token });
    const debug = await this.request<{ data: { is_valid: boolean; app_id: string; expires_at?: number } }>(`debug_token?${debugParams}`, `${config.appId}|${process.env.WHATSAPP_APP_SECRET!.trim()}`);
    if (!debug.data?.is_valid || debug.data.app_id !== config.appId) throw new BadGatewayException("Meta returned authorization for a different application");
    return { token: result.access_token, expiresAt: debug.data.expires_at ? new Date(debug.data.expires_at * 1000) : null };
  }
  async phone(token: string, wabaId: string, phoneNumberId: string) {
    if (!/^\d+$/.test(wabaId) || !/^\d+$/.test(phoneNumberId)) throw new BadRequestException("Invalid WhatsApp account selection");
    let after: string | undefined;
    for (let page = 0; page < 10; page++) {
      const params = new URLSearchParams({ fields: "id,display_phone_number,verified_name", limit: "100", ...(after ? { after } : {}) });
      const result = await this.request<{ data: { id: string; display_phone_number: string; verified_name?: string }[]; paging?: { next?: string; cursors?: { after?: string } } }>(`${wabaId}/phone_numbers?${params}`, token);
      const phone = result.data?.find(value => value.id === phoneNumberId);
      if (phone) return phone;
      if (!result.paging?.next || !result.paging.cursors?.after) break;
      after = result.paging.cursors.after;
    }
    throw new BadRequestException("The selected phone number does not belong to the authorized WhatsApp account");
  }
  async subscribe(token: string, wabaId: string) {
    const result = await this.request<{ success: boolean }>(`${wabaId}/subscribed_apps`, token, {});
    if (!result.success) throw new BadGatewayException("Meta webhook subscription did not complete");
  }
  async register(token: string, phoneNumberId: string, pin: string) {
    const result = await this.request<{ success: boolean }>(`${phoneNumberId}/register`, token, { messaging_product: "whatsapp", pin });
    if (!result.success) throw new BadGatewayException("Meta phone registration did not complete");
  }
}
