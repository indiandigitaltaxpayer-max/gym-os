import { createHmac } from "node:crypto";
import { RazorpayService } from "./razorpay.service";

describe("RazorpayService", () => {
  const original = { keyId: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET, webhook: process.env.RAZORPAY_WEBHOOK_SECRET };
  beforeEach(() => { process.env.RAZORPAY_KEY_ID = "rzp_test_key"; process.env.RAZORPAY_KEY_SECRET = "checkout-secret"; process.env.RAZORPAY_WEBHOOK_SECRET = "webhook-secret"; });
  afterAll(() => { process.env.RAZORPAY_KEY_ID = original.keyId; process.env.RAZORPAY_KEY_SECRET = original.secret; process.env.RAZORPAY_WEBHOOK_SECRET = original.webhook; });

  it("accepts only a signature made from the server order id and payment id", () => {
    const service = new RazorpayService();
    const signature = createHmac("sha256", "checkout-secret").update("order_server|pay_123").digest("hex");
    expect(service.verifyCheckout("order_server", "pay_123", signature)).toBe(true);
    expect(service.verifyCheckout("order_from_browser", "pay_123", signature)).toBe(false);
  });

  it("verifies webhook signatures against the unmodified body", () => {
    const service = new RazorpayService();
    const body = Buffer.from('{"event":"payment.captured"}');
    const signature = createHmac("sha256", "webhook-secret").update(body).digest("hex");
    expect(service.verifyWebhook(body, signature)).toBe(true);
    expect(service.verifyWebhook(Buffer.from('{"event":"payment.failed"}'), signature)).toBe(false);
  });
});
