"use client";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, platformApiFetch, responseMessage } from "../lib/api";

import { DirectUpiSettings } from "./direct-upi";

type Readiness = { platformReady: boolean; mode: string; status: string; connection: { merchantId: string; status: string; lastCheckedAt: string | null; expiresAt: string; refreshExpiresAt: string } | null };
const labels: Record<string, string> = { PLATFORM_SETUP_PENDING: "Platform setup pending", NOT_CONNECTED: "Not connected", CONNECTED: "Connected", DISCONNECTED: "Disconnected", REVOKED: "Authorization revoked", RECONNECT_REQUIRED: "Reconnect required" };

export function PaymentSettingsPanel() {
  const [settings, setSettings] = useState<Readiness | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    const response = await apiFetch("/payment-settings/razorpay");
    if (!response.ok) throw new Error(await responseMessage(response, "Could not load payment settings"));
    setSettings(await response.json());
  }, []);
  useEffect(() => {
    void load().catch(error => setNotice(error.message));
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get("connection");
    if (outcome) {
      setNotice(outcome === "connected" ? "Razorpay account connected. Check the connection before accepting payments." : "Connection was not completed. Sign in as the same gym Owner and try again. Contact support if it persists.");
      url.searchParams.delete("connection"); window.history.replaceState(null, "", url.toString());
    }
  }, [load]);
  async function act(action: "authorize" | "check" | "disconnect") {
    if (action === "disconnect" && !window.confirm("Disconnect this gym's Razorpay account? Outstanding payment links will stop accepting new payments. Existing transaction history is preserved.")) return;
    setBusy(true); setNotice("");
    try {
      const response = await apiFetch(`/payment-settings/razorpay/${action}`, { method: "POST" });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not update payment connection"));
      if (action === "authorize") { const result = await response.json(); window.location.assign(result.url); return; }
      await load(); setNotice(action === "check" ? "Razorpay connection checked successfully." : "Razorpay disconnected.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Payment provider unavailable. Please retry."); }
    finally { setBusy(false); }
  }
  return <><DirectUpiSettings /><section className="workspace gym-payment-settings">
    <div className="section-heading"><div><span className="eyebrow">MEMBERSHIP COLLECTIONS</span><h2>Payment settings</h2></div><button className="secondary compact" disabled={busy} onClick={() => void load().catch(error => setNotice(error.message))}>Refresh status</button></div>
    <p>Connect your gym's Razorpay account to collect membership payments. Razorpay settles funds to the bank account configured in your merchant account. Gateway charges follow your Razorpay agreement.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {!settings ? <p>Loading payment settings…</p> : <>
      <div className="payment-connection-summary"><h3>Razorpay</h3><dl><div><dt>Status</dt><dd>{labels[settings.status] ?? settings.status}</dd></div><div><dt>Environment</dt><dd>{settings.mode === "test" ? "Test — no real money" : "Live"}</dd></div><div><dt>Merchant account</dt><dd>{settings.connection?.merchantId ?? "Not connected"}</dd></div><div><dt>Last connection check</dt><dd>{settings.connection?.lastCheckedAt ? new Date(settings.connection.lastCheckedAt).toLocaleString("en-IN") : "Not checked"}</dd></div></dl></div>
      {!settings.platformReady && <p>Gym payment connections are awaiting platform setup. Contact platform support. Manual payment recording remains available.</p>}
      {settings.mode === "test" && <p>Test transactions do not collect membership money. Live activation and a payment walkthrough are required before accepting real payments.</p>}
      <div className="form-actions"><button className="primary" disabled={busy || !settings.platformReady} onClick={() => void act("authorize")}>{settings.status === "CONNECTED" ? "Reconnect Razorpay" : "Connect Razorpay"}</button><button className="secondary" disabled={busy || !settings.platformReady || settings.status !== "CONNECTED"} onClick={() => void act("check")}>Check connection</button><button className="secondary danger" disabled={busy || !settings.platformReady || !["CONNECTED", "RECONNECT_REQUIRED"].includes(settings.status)} onClick={() => void act("disconnect")}>Disconnect</button></div>
      <p>Authorize access on Razorpay's website. You do not need to share your merchant secret key here. Reconnecting invalidates outstanding links from the previous connection; create new links for unpaid invoices.</p>
    </>}
  </section></>;
}

export function AdminPaymentReadiness({ tenantId }: { tenantId: string }) {
  const [settings, setSettings] = useState<Readiness | null>(null);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try { const response = await platformApiFetch(`/tenants/${tenantId}/payment-readiness`); if (!response.ok) throw new Error(await responseMessage(response, "Payment readiness unavailable")); setSettings(await response.json()); setNotice(""); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Payment readiness unavailable"); }
  }, [tenantId]);
  useEffect(() => { setSettings(null); void load(); }, [load]);
  return <section className="subscription-banner"><h3>Gym payment readiness</h3><p>{settings ? `${labels[settings.status] ?? settings.status} · ${settings.mode} · ${settings.connection?.merchantId ?? "No account connected"}` : "Loading payment readiness…"}</p><p>The gym Owner connects the merchant account from Payment settings.</p>{notice && <p role="status">{notice}</p>}<button className="secondary compact" onClick={() => void load()}>Refresh readiness</button></section>;
}
