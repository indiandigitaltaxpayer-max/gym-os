"use client";
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { API_URL, responseMessage } from "../../../lib/api";

type Request = { status: string; selfService?: boolean; title: string; brandColor: string; invoiceNumber: string; amountMinor: number; payeeName: string; upiId: string; expiresAt: string; upiUri: string | null };
export default function DirectUpiPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState("");
  const [request, setRequest] = useState<Request | null>(null);
  const [notice, setNotice] = useState("Loading payment request…");
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void params.then(p => setToken(p.token)); }, [params]);
  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}/public/upi-requests/${encodeURIComponent(token)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(await responseMessage(response, "Payment request unavailable"));
      const next = await response.json() as Request; setRequest(next); setNotice("");
    } catch (error) { setRequest(null); setNotice(error instanceof Error ? error.message : "Could not load payment request"); }
    finally { setBusy(false); }
  }, [token]);
  useEffect(() => { void load(); const refresh = () => void load(); const timer = setInterval(refresh, 30000); window.addEventListener("focus", refresh); return () => { clearInterval(timer); window.removeEventListener("focus", refresh); }; }, [load]);
  useEffect(() => { let active = true; setQr(""); if (request?.upiUri) void QRCode.toDataURL(request.upiUri, { width: 300, margin: 2 }).then(result => { if (active) setQr(result); }).catch(() => { if (active) setNotice("QR could not load. Copy the UPI ID or try the payment button."); }); return () => { active = false; }; }, [request?.upiUri]);
  const payable = request?.status === "AWAITING_STAFF_CONFIRMATION" && !!request.upiUri;
  return <main className="public-payment-page" style={{ "--gym-brand-color": request?.brandColor ?? "#D9F25F" } as React.CSSProperties}><section className="public-payment-card direct-upi-public">
    <span className="eyebrow">MEMBERSHIP PAYMENT</span><h1>{request?.title ?? "Gym payment request"}</h1>
    {request && <><p>Invoice {request.invoiceNumber}</p><div className="public-payment-amount">{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(request.amountMinor / 100)}</div></>}
    {notice && <p role="status">{notice}</p>}
    {payable && request && <>
      <p>Payee: <strong>{request.payeeName}</strong><br /><span className="upi-address">{request.upiId}</span></p>
      <p>Confirm the receiving account and amount in your UPI app before paying.</p>
      <a className="primary public-pay-button" href={request.upiUri!}>Pay using UPI app</a>
      <p>If the app does not open, scan the QR with a compatible UPI app or copy the UPI ID.</p>
      {qr && <><img className="upi-qr" src={qr} alt="UPI QR for this gym membership payment" /><a href={qr} download="gym-upi-payment.png">Download payment QR</a></>}
      <label>Receiving UPI ID<input readOnly value={request.upiId} /></label><button className="secondary" onClick={() => void navigator.clipboard.writeText(request.upiId).then(() => setNotice("UPI ID copied.")).catch(() => setNotice("Select and copy the UPI ID above."))}>Copy UPI ID</button>
      <p>{request.selfService ? "After paying, send your UPI transaction reference to the gym. Once staff verify the bank credit, your receipt will appear in Billing in the app." : "After paying, return to your WhatsApp chat with the gym and send your screenshot and UPI transaction reference. Staff will check the bank credit and record your payment."}</p>
      <small>This page does not automatically confirm receipt. If you have already paid, ask the gym to verify it before paying again.</small>
    </>}
    {request?.status === "PAID" && <p className="payment-success">The gym has recorded payment for this invoice. No further payment is due.</p>}
    {request?.status === "BALANCE_CHANGED" && <p>The invoice balance changed. Ask the gym for an updated link. If you have paid already, ask staff to verify your payment.</p>}
    {request?.status === "UNAVAILABLE" && <p>This payment request is unavailable. Contact the gym before making a payment.</p>}
    <button className="secondary public-pay-button" disabled={busy} onClick={() => void load()}>{busy ? "Checking…" : "Check recorded payment status"}</button>
  </section></main>;
}
