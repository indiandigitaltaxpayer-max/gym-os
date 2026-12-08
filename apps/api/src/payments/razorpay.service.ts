import { BadGatewayException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";

type RazorpayOrder = { id: string; amount: number; currency: string; status: string };
type RazorpayPayment = { id: string; order_id: string; amount: number; currency: string; status: string; method?: string };

@Injectable()
export class RazorpayService {
  get keyId() { return process.env.RAZORPAY_KEY_ID ?? ""; }

  async createOrder(amountMinor: number, currency: string, receipt: string, notes: Record<string, string>): Promise<RazorpayOrder> {
    return this.request<RazorpayOrder>("/orders", { amount: amountMinor, currency, receipt, notes });
  }

  async payment(paymentId: string): Promise<RazorpayPayment> {
    return this.request<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
  }

  verifyCheckout(orderId: string, paymentId: string, signature: string, signingSecret?: string) {
    const secret = signingSecret ?? this.secret();
    const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
    const received = Buffer.from(signature, "utf8");
    const calculated = Buffer.from(expected, "utf8");
    return received.length === calculated.length && timingSafeEqual(received, calculated);
  }

  verifyWebhook(rawBody: Buffer, signature?: string, webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET) {
    const secret = webhookSecret;
    if (!secret || !signature) return false;
    const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
    const received = Buffer.from(signature, "utf8");
    const calculated = Buffer.from(expected, "utf8");
    return received.length === calculated.length && timingSafeEqual(received, calculated);
  }

  private async request<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    const keyId = this.keyId;
    const secret = this.secret();
    const response = await fetch(`https://api.razorpay.com/v1${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString("base64")}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new BadGatewayException("Razorpay could not process the request");
    return response.json() as Promise<T>;
  }

  private secret() {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!this.keyId || !secret) throw new ServiceUnavailableException("Online payments are not configured");
    return secret;
  }
}
