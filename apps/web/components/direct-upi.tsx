"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import QRCode from "qrcode";
import { ArrowUpRight, Check, ChevronDown, Clock3, Copy, Download, Link2, MessageCircle, QrCode, X } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";

type Settings = { upiId: string | null; payeeName: string | null; enabled: boolean; revision: number };
type PaymentRequest = { url: string; message: string; whatsappUrl: string | null; upiUri: string; amountMinor: number; expiresAt: string };
const money = (minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(minor / 100);
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

export function DirectUpiSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try { const response = await apiFetch("/payment-settings/upi"); if (!response.ok) throw new Error(await responseMessage(response, "Could not load UPI settings")); setSettings(await response.json()); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not load UPI settings"); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function save(data: FormData) {
    if (!settings) return;
    setBusy(true); setNotice("");
    try {
      const response = await apiFetch("/payment-settings/upi", { method: "PUT", body: JSON.stringify({ revision: settings.revision, upiId: String(data.get("upiId") ?? "").trim().toLowerCase(), payeeName: String(data.get("payeeName") ?? "").trim(), enabled: data.get("enabled") === "on", accountConfirmed: data.get("accountConfirmed") === "on" }) });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not save UPI settings"));
      setSettings(await response.json()); setNotice("UPI settings saved. Create new payment links for outstanding invoices.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save UPI settings"); }
    finally { setBusy(false); }
  }
  return <section className="workspace direct-upi-settings"><div className="section-heading"><div><span className="eyebrow">DIRECT TO YOUR GYM</span><h2>Direct UPI</h2></div><button className="secondary compact" disabled={busy} onClick={() => void load()}>Reload settings</button></div>
    <p>Receive membership payments using your gym's UPI ID. Staff must verify each bank credit and record the payment. Razorpay is not required for this option.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {settings ? <form key={settings.revision} action={save}><fieldset disabled={busy}>
      <label>Gym receiving UPI ID<input name="upiId" required maxLength={255} defaultValue={settings.upiId ?? ""} placeholder="your-gym@bank" autoComplete="off" /></label>
      <label>Payee / business name<input name="payeeName" required maxLength={100} defaultValue={settings.payeeName ?? ""} /></label>
      <label className="upi-check"><input name="enabled" type="checkbox" defaultChecked={settings.enabled} /> Enable direct UPI payment requests</label>
      <label className="upi-check"><input name="accountConfirmed" type="checkbox" required /> I have checked this receiving UPI ID in my bank/UPI app and confirmed it belongs to this gym.</label>
      <p>Saving invalidates existing direct-UPI pages. The application cannot verify ownership of a UPI ID or automatically confirm a bank credit.</p>
      <button className="primary">{busy ? "Saving…" : "Save direct UPI settings"}</button>
    </fieldset></form> : <p>UPI settings unavailable. Reload to retry.</p>}
  </section>;
}

export function DirectUpiActions({ invoiceId, balanceMinor, onRecorded }: { invoiceId: string; balanceMinor: number; onRecorded: () => void | Promise<void> }) {
  const [request, setRequest] = useState<PaymentRequest | null>(null);
  const [qr, setQr] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const idempotency = useRef("");
  const shareTitleId = useId();
  useEffect(() => {
    let active = true; setQr("");
    if (request) void QRCode.toDataURL(request.url, { width: 280, margin: 2 }).then(result => { if (active) setQr(result); }).catch(() => { if (active) setNotice("Could not generate the sharing QR. You can still copy the payment link."); });
    return () => { active = false; };
  }, [request]);
  async function create() {
    setBusy(true); setNotice("");
    try { const response = await apiFetch(`/invoices/${invoiceId}/upi-requests`, { method: "POST", body: JSON.stringify({ expiryDays: 7 }) }); if (!response.ok) throw new Error(await responseMessage(response, "Could not create UPI request")); setRequest(await response.json()); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not create UPI request"); }
    finally { setBusy(false); }
  }
  async function record(data: FormData) {
    setBusy(true); setNotice("");
    try {
      const response = await apiFetch(`/invoices/${invoiceId}/upi-payment`, { method: "POST", body: JSON.stringify({ amountMinor: Math.round(Number(data.get("amount")) * 100), reference: String(data.get("reference") ?? "").trim().toUpperCase(), paidAt: data.get("paidAt"), note: data.get("note") || undefined, bankCreditVerified: data.get("bankCreditVerified") === "on", idempotencyKey: idempotency.current }) });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not record UPI payment"));
      const result = await response.json(); setConfirming(false); setRequest(null); setNotice(`UPI payment recorded. Receipt ${result.receiptNumber ?? "generated"}.`);
      await onRecorded();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not record UPI payment"); }
    finally { setBusy(false); }
  }
  async function copy(value: string) { try { await navigator.clipboard.writeText(value); setNotice("Copied."); } catch { setNotice("Copy was unavailable. Select and copy the text below."); } }
  return <div className="direct-upi-actions">
    <div className="table-actions"><button type="button" className="secondary compact" disabled={busy || balanceMinor <= 0} onClick={() => void create()}>Request UPI payment</button><button type="button" className="secondary compact" disabled={busy || balanceMinor <= 0} onClick={() => { idempotency.current = crypto.randomUUID(); setConfirming(true); setNotice(""); }}>Record UPI payment</button></div>
    {notice && !request && !confirming && <p role="status">{notice}</p>}
    {request && <div className="modal-backdrop nested-modal upi-share-backdrop" onMouseDown={() => { if (!busy) setRequest(null); }}><div className="modal upi-share-modal" role="dialog" aria-modal="true" aria-labelledby={shareTitleId} onMouseDown={event => event.stopPropagation()} onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setRequest(null); } }}>
      <div className="upi-share-header">
        <div className="upi-share-heading"><span className="upi-share-icon"><Link2 size={20} /></span><div><span className="eyebrow">MEMBERSHIP COLLECTION</span><h2 id={shareTitleId}>Share payment request</h2></div></div>
        <button type="button" className="upi-share-close" aria-label="Close payment request" onClick={() => setRequest(null)}><X size={20} /></button>
      </div>
      <div className="upi-share-content">
        <div className="upi-share-amount"><div><span>Amount requested</span><strong>{money(request.amountMinor)}</strong></div><span className="upi-share-ready"><Check size={13} /> Ready to share</span></div>
        <div className="upi-share-grid">
          <div className="upi-share-main">
            <div className="upi-share-intro"><h3>Send to the member</h3><p>Share from your gym's WhatsApp account. They can reply in the same chat with their payment screenshot and reference.</p></div>
            {request.whatsappUrl ? <a className="upi-whatsapp-action" href={request.whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={19} /> Share on WhatsApp <ArrowUpRight size={17} /></a> : <><button type="button" className="upi-whatsapp-action" onClick={() => void copy(request.message)}><Copy size={18} /> Copy WhatsApp message</button><p className="upi-share-hint">Add the member's Indian mobile number to open their chat directly.</p></>}
            <div className="upi-share-link"><label htmlFor={shareTitleId + "-link"}>Payment link</label><div><input id={shareTitleId + "-link"} readOnly value={request.url} onFocus={event => event.currentTarget.select()} /><button type="button" aria-label="Copy payment link" title="Copy payment link" onClick={() => void copy(request.url)}><Copy size={17} /></button></div></div>
            <details className="upi-message-preview"><summary>Preview WhatsApp message<ChevronDown size={16} /></summary><div><p>{request.message}</p><button type="button" onClick={() => void copy(request.message)}><Copy size={14} /> Copy message</button></div></details>
          </div>
          <div className="upi-share-qr"><span className="upi-share-qr-label"><QrCode size={15} /> Or share a QR</span><div className="upi-share-qr-image">{qr ? <img src={qr} alt="QR to open this membership payment request" /> : <span>Preparing QR…</span>}</div><p>Scan to open the<br />payment page</p>{qr && <a href={qr} download="membership-payment-request.png"><Download size={15} /> Download QR</a>}</div>
        </div>
        {notice && <p className="upi-share-feedback" role="status">{notice === "Copied." && <Check size={15} />}{notice}</p>}
      </div>
      <div className="upi-share-footer"><span><Clock3 size={14} /> Expires {new Date(request.expiresAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span><span>Staff verification required</span></div>
    </div></div>}
    {confirming && <div className="modal-backdrop nested-modal" onMouseDown={() => { if (!busy) setConfirming(false); }}><div className="modal small-modal" role="dialog" aria-modal="true" aria-label="Record verified UPI payment" onMouseDown={event => event.stopPropagation()}><div className="modal-title"><h2>Record UPI payment</h2><button type="button" className="secondary compact" disabled={busy} onClick={() => setConfirming(false)}>Close</button></div>
      <p>Check the credit in the gym's bank/merchant account. A screenshot alone is not proof of receipt.</p>
      <form action={record}><fieldset disabled={busy}>
        <label>Actual amount received (₹)<input name="amount" type="number" required min="0.01" max={balanceMinor / 100} step="0.01" defaultValue={balanceMinor / 100} /></label>
        <label>UPI transaction reference / UTR<input name="reference" required minLength={6} maxLength={120} pattern="[A-Za-z0-9-]{6,120}" autoComplete="off" /></label>
        <label>Payment date<input name="paidAt" type="date" required defaultValue={today()} max={today()} /></label>
        <label>Staff note<textarea name="note" maxLength={400} rows={2} /></label>
        <label className="upi-check"><input name="bankCreditVerified" type="checkbox" required /> I verified this credit in the gym's bank/merchant account.</label>
        {notice && <p role="alert">{notice}</p>}<button className="primary">{busy ? "Recording…" : "Confirm and generate receipt"}</button>
      </fieldset></form>
    </div></div>}
  </div>;
}
