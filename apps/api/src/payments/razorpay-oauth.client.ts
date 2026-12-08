import { BadGatewayException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { credentialKey } from "./credential-encryption";

export type OAuthTokens = { access_token: string; refresh_token: string; public_token: string; expires_in: number; razorpay_account_id?: string };
@Injectable()
export class RazorpayOAuthClient {
  config() {
    const clientId = process.env.RAZORPAY_OAUTH_CLIENT_ID;
    const clientSecret = process.env.RAZORPAY_OAUTH_CLIENT_SECRET;
    const redirectUri = process.env.RAZORPAY_OAUTH_REDIRECT_URI;
    const mode = process.env.RAZORPAY_OAUTH_MODE;
    if (!clientId || !clientSecret || !redirectUri || !process.env.RAZORPAY_OAUTH_WEBHOOK_SECRET || !["test", "live"].includes(mode ?? "")) throw new ServiceUnavailableException("Gym payment connections are awaiting platform setup.");
    let uri: URL;
    try { uri = new URL(redirectUri); credentialKey(); } catch { throw new ServiceUnavailableException("Gym payment connection configuration is invalid."); }
    if (uri.protocol !== "https:" && !(mode === "test" && uri.protocol === "http:" && ["localhost", "127.0.0.1"].includes(uri.hostname))) throw new ServiceUnavailableException("A secure payment callback URL is required.");
    if (process.env.NODE_ENV === "production" && mode !== "live" && process.env.RAZORPAY_ALLOW_TEST_MODE !== "true") throw new ServiceUnavailableException("Test payment connections require explicit staging configuration.");
    return { clientId, clientSecret, redirectUri, mode: mode! };
  }
  ready() { try { this.config(); return true; } catch { return false; } }
  async exchange(code: string) {
    const c = this.config();
    return this.tokens({ grant_type: "authorization_code", redirect_uri: c.redirectUri, code, mode: c.mode });
  }
  async refresh(refreshToken: string) { return this.tokens({ grant_type: "refresh_token", refresh_token: refreshToken }); }
  private async tokens(body: Record<string, string>): Promise<OAuthTokens> {
    const c = this.config();
    const response = await this.call("token", { client_id: c.clientId, client_secret: c.clientSecret, ...body });
    if (!response.ok) throw new BadGatewayException("Razorpay authorization failed. Please reconnect your account.");
    let data: OAuthTokens;
    try { data = await response.json() as OAuthTokens; } catch { throw new BadGatewayException("Razorpay returned an invalid authorization response."); }
    if (typeof data.access_token !== "string" || !data.access_token || typeof data.refresh_token !== "string" || !data.refresh_token || typeof data.public_token !== "string" || !data.public_token.startsWith(`rzp_${c.mode}_oauth_`) || !Number.isFinite(Number(data.expires_in)) || Number(data.expires_in) <= 0 || Number(data.expires_in) > 180 * 86400) throw new BadGatewayException("Razorpay returned an invalid authorization response.");
    return data;
  }
  async revoke(accessToken: string) {
    const c = this.config();
    const response = await this.call("revoke", { client_id: c.clientId, client_secret: c.clientSecret, token_type_hint: "access_token", token: accessToken });
    if (!response.ok) throw new BadGatewayException("Could not revoke Razorpay authorization. Please retry or revoke it in Razorpay.");
  }
  private async call(endpoint: string, body: Record<string, string>) {
    try { return await fetch(`https://auth.razorpay.com/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }); }
    catch { throw new BadGatewayException("Razorpay authorization is temporarily unavailable. Please retry."); }
  }
}
