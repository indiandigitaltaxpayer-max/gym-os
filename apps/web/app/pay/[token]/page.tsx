"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CreditCard, LoaderCircle, ShieldCheck } from "lucide-react";
import { API_URL } from "../../../lib/api";

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void }; } }

type Link = { kind: "member" | "platform"; status: string; expired: boolean; title: string; brandColor?: string; description: string; subtotalMinor?: number | null; taxMinor?: number | null; amountMinor: number; currency: string; expiresAt: string; keyId?: string };

export default function PaymentLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState("");
  const [link, setLink] = useState<Link | null>(null);
  const [message, setMessage] = useState("Loading payment details...");
  const [busy, setBusy] = useState(false);
  const money = link ? new Intl.NumberFormat("en-IN", { style: "currency", currency: link.currency }).format(link.amountMinor / 100) : "";

  useEffect(() => { void params.then(({ token: value }) => setToken(value)); }, [params]);
  useEffect(() => {
    if (!token) return;
    void fetch(`${API_URL}/public/payment-links/${encodeURIComponent(token)}`).then(async (response) => {
      if (!response.ok) throw new Error("This payment link is unavailable.");
      return response.json() as Promise<Link>;
    }).then((result) => {
      setLink(result);
      setMessage(result.status === "CAPTURED" ? "Payment received successfully. You may close this page." : result.expired ? "This payment link is no longer available." : "");
    }).catch((error: Error) => setMessage(error.message));
  }, [token]);

  const pay = useCallback(async () => {
    if (!link || !token) return;
    setBusy(true); setMessage("");
    try {
      const checkout = await fetch(`${API_URL}/public/payment-links/${encodeURIComponent(token)}/checkout`, { method: "POST" });
      if (!checkout.ok) throw new Error("This payment link is unavailable.");
      const data = await checkout.json() as { key: string; orderId: string; amountMinor: number; currency: string; name: string; description: string; prefill?: { name?: string; email?: string; contact?: string } };
      if (!data.key) throw new Error("Online payments are not configured yet.");
      await new Promise<void>((resolve, reject) => {
        if (window.Razorpay) return resolve();
        const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not open secure checkout.")); document.head.appendChild(script);
      });
      const razorpay = new window.Razorpay!({ key: data.key, amount: data.amountMinor, currency: data.currency, name: data.name, description: data.description, order_id: data.orderId, prefill: data.prefill, handler: async (result: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        try {
          const verified = await fetch(`${API_URL}/public/payment-links/${encodeURIComponent(token)}/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ razorpayPaymentId: result.razorpay_payment_id, razorpayOrderId: result.razorpay_order_id, razorpaySignature: result.razorpay_signature }) });
          if (!verified.ok) throw new Error("Payment confirmation pending");
          setMessage("Payment received successfully. You may close this page.");
          setLink((current) => current ? { ...current, expired: true, status: "CAPTURED" } : current);
        } catch {
          setMessage("Payment needs confirmation. Check with the gym before paying again.");
          setLink((current) => current ? { ...current, expired: true } : current);
        }
      }, modal: { ondismiss: () => setBusy(false) } });
      razorpay.open();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not start checkout."); }
    setBusy(false);
  }, [link, token]);

  const paid = link?.status === "CAPTURED";
  const gymPayment = link?.kind === "member";
  return <main className="public-payment-page" style={{ "--gym-brand-color": link?.brandColor ?? "#D9F25F" } as React.CSSProperties}><section className="public-payment-card"><div className="public-payment-brand"><span className="brand-mark">{gymPayment ? link.title.slice(0, 1).toUpperCase() : "G"}</span><span>{gymPayment ? link.title : "Gym Growth OS"}</span></div><span className="eyebrow">SECURE PAYMENT</span><h1>{link?.title ?? "Payment link"}</h1><p>{link?.description}</p>{link && <div className="public-payment-amount">{money}</div>}{link?.subtotalMinor != null && <p>Subtotal {new Intl.NumberFormat("en-IN", { style: "currency", currency: link.currency }).format(link.subtotalMinor / 100)} · GST {new Intl.NumberFormat("en-IN", { style: "currency", currency: link.currency }).format((link.taxMinor ?? 0) / 100)}</p>}{message && <p className={message.includes("successfully") ? "payment-success" : "payment-message"}>{message.includes("successfully") ? <CheckCircle2 size={18} /> : null}{message}</p>}{link && !link.expired && <button className="primary public-pay-button" disabled={busy} onClick={() => void pay()}>{busy ? <LoaderCircle className="spin" size={18} /> : <CreditCard size={18} />}{busy ? "Opening checkout..." : "Pay securely"}</button>}{paid && <button className="secondary public-pay-button" disabled>Payment complete</button>}{link?.expired && !paid && <button className="secondary public-pay-button" disabled>Payment unavailable</button>}<small className="public-payment-note"><ShieldCheck size={14} /> UPI and card payments are processed by Razorpay.</small></section></main>;
}
