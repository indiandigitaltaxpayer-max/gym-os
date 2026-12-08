import { API_URL, responseMessage } from "./api";

let checkoutScript: Promise<void> | null = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScript) checkoutScript = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => window.Razorpay ? resolve() : reject(new Error("Secure checkout could not load. Please retry."));
    script.onerror = () => reject(new Error("Secure checkout could not load. Please retry."));
    document.head.appendChild(script);
  }).catch(error => { checkoutScript = null; throw error; });
  return checkoutScript;
}

export async function openSubscriptionCheckout(url: string): Promise<"paid" | "dismissed"> {
  const token = new URL(url, window.location.origin).pathname.split("/").pop();
  if (!token) throw new Error("Payment link is unavailable. Please retry.");
  const path = `${API_URL}/public/payment-links/${encodeURIComponent(token)}`;
  const response = await fetch(`${path}/checkout`, { method: "POST" });
  if (!response.ok) throw new Error(await responseMessage(response, "Could not start payment"));
  const data = await response.json() as { key: string; orderId: string; amountMinor: number; currency: string; name: string; description: string };
  if (!data.key) throw new Error("Online payments are not configured yet.");
  await loadCheckout();
  return new Promise((resolve, reject) => {
    let verifying = false;
    const checkout = new window.Razorpay!({
      key: data.key, order_id: data.orderId, amount: data.amountMinor, currency: data.currency, name: data.name, description: data.description,
      handler: async (result: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        verifying = true;
        try {
          const verified = await fetch(`${path}/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ razorpayPaymentId: result.razorpay_payment_id, razorpayOrderId: result.razorpay_order_id, razorpaySignature: result.razorpay_signature }) });
          if (!verified.ok) throw new Error("Payment needs confirmation. Contact support before retrying payment.");
          resolve("paid");
        } catch (error) { reject(error); }
      },
      modal: { ondismiss: () => { if (!verifying) resolve("dismissed"); } },
    });
    checkout.open();
  });
}
