"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiFetch, platformApiFetch, responseMessage } from "../lib/api";
import { launchWhatsAppSignup, loadWhatsAppSdk } from "../lib/whatsapp-signup";

type Readiness = { platformReady: boolean; setupPending: string[]; status: string; demoPilotAvailable: boolean; connection: { id: string; displayPhoneNumber: string; verifiedName: string; status: string; expiresAt: string | null; lastCheckedAt: string | null } | null };
const labels: Record<string, string> = { NOT_CONNECTED: "Not connected", AUTHORIZED: "Finish number setup", CONNECTED: "Connected", RECONNECT_REQUIRED: "Reconnect required", DISCONNECTED: "Disconnected" };
type PreparedSignup = { state: string; configId: string; sdk: Awaited<ReturnType<typeof loadWhatsAppSdk>> };

export function WhatsAppSettingsPanel() {
  const [settings, setSettings] = useState<Readiness | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [prepared, setPrepared] = useState<PreparedSignup | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const load = useCallback(async () => {
    const response = await apiFetch("/whatsapp-settings");
    if (!response.ok) throw new Error(await responseMessage(response, "Could not load WhatsApp settings"));
    setSettings(await response.json());
  }, []);
  useEffect(() => { void load().catch(error => setNotice(error.message)); }, [load]);
  async function request(path: string, body?: Record<string, unknown>) {
    const response = await apiFetch(`/whatsapp-settings/${path}`, { method: "POST", ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!response.ok) throw new Error(await responseMessage(response, "Could not update the WhatsApp connection"));
    return response.json();
  }
  async function prepare() {
    setBusy(true); setNotice("");
    try {
      const config = await request("signup");
      const sdk = await loadWhatsAppSdk(config.appId, config.version);
      setPrepared({ state: config.state, configId: config.configId, sdk });
      setNotice("Continue with Meta to select your gym's WhatsApp account and number.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not prepare Meta login"); }
    finally { setBusy(false); }
  }
  function connect() {
    if (!prepared || busy) return;
    const signup = prepared;
    setBusy(true); setNotice("");
    // Invoke login synchronously from the click so popup blockers do not interrupt it.
    void launchWhatsAppSignup(signup.sdk, signup.configId).then(async result => {
      setSettings(await request("complete", { state: signup.state, ...result }));
      setNotice("Account authorized. Finish the number setup below.");
    }).catch(error => setNotice(error instanceof Error ? error.message : "WhatsApp connection was not completed"))
      .finally(() => { setPrepared(null); setBusy(false); });
  }
  async function action(path: "check" | "disconnect", body?: Record<string, unknown>) {
    setBusy(true); setNotice("");
    try { setSettings(await request(path, body)); setNotice(path === "check" ? "Meta account access checked successfully." : "WhatsApp disconnected from this gym. To revoke Meta's authorization too, remove Gym Growth OS in Meta Business Integrations."); setPrepared(null); setConfirmDisconnect(false); }
    catch (error) { setNotice(error instanceof Error ? error.message : "WhatsApp connection could not be updated"); await load().catch(() => undefined); }
    finally { setBusy(false); }
  }
  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget;
    const pin = String(new FormData(form).get("pin") ?? "");
    setBusy(true); setNotice("");
    try { setSettings(await request("activate", { pin })); setNotice("WhatsApp number connected. Set up approved reminder templates before enabling member messaging."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Number setup did not complete. Check status before trying again."); }
    finally { form.reset(); setBusy(false); }
  }
  return <section className="workspace gym-payment-settings">
    <div className="section-heading"><div><span className="eyebrow">MEMBER COMMUNICATIONS</span><h2>WhatsApp settings</h2></div><button className="secondary compact" disabled={busy} onClick={() => void load().catch(error => setNotice(error.message))}>Refresh status</button></div>
    <p>Connect your gym's own WhatsApp account and number. Members will receive messages from your gym. Authorize access securely with Meta.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {!settings ? <p>Loading WhatsApp settings…</p> : <>
      <div className="payment-connection-summary"><h3>{labels[settings.status] ?? settings.status}</h3><dl>
        <div><dt>Gym number</dt><dd>{settings.connection?.displayPhoneNumber ?? "Not connected"}</dd></div>
        <div><dt>Business name</dt><dd>{settings.connection?.verifiedName || "Not connected"}</dd></div>
        <div><dt>Last connection check</dt><dd>{settings.connection?.lastCheckedAt ? new Date(settings.connection.lastCheckedAt).toLocaleString("en-IN") : "Not checked"}</dd></div>
        <div><dt>Authorization expires</dt><dd>{settings.connection?.expiresAt ? new Date(settings.connection.expiresAt).toLocaleString("en-IN") : "Not specified"}</dd></div>
      </dl></div>
      {!settings.platformReady && <div className="subscription-banner"><h3>Connections are awaiting platform setup</h3><p>Platform support is preparing secure WhatsApp onboarding. Your gym will be able to connect here once it is available.</p></div>}
      {settings.demoPilotAvailable && <p>The separate demo test connection is available in Notifications. It does not connect a client gym's WhatsApp account here.</p>}
      <div className="form-actions">
        {prepared ? <button className="primary" disabled={busy} onClick={connect}>Continue with Meta</button> : <button className="primary" disabled={busy || !settings.platformReady} onClick={() => void prepare()}>{["CONNECTED", "AUTHORIZED", "RECONNECT_REQUIRED"].includes(settings.status) ? "Reconnect WhatsApp" : "Connect WhatsApp"}</button>}
        <button className="secondary" disabled={busy || !["CONNECTED", "AUTHORIZED"].includes(settings.status)} onClick={() => void action("check")}>Check connection</button>
        <button className="secondary danger" disabled={busy || !["CONNECTED", "AUTHORIZED", "RECONNECT_REQUIRED"].includes(settings.status)} onClick={() => setConfirmDisconnect(true)}>Disconnect</button>
      </div>
      {settings.status === "AUTHORIZED" && <form onSubmit={event => void activate(event)}><h3>Finish number setup</h3><p>Use your number's existing two-step verification PIN, or choose a six-digit PIN for a new number. Keep the PIN safe; it is sent to Meta and is not saved here.</p><label>WhatsApp verification PIN<input name="pin" type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} autoComplete="off" required disabled={busy} /></label><div className="form-actions"><button className="primary" disabled={busy || !settings.platformReady} type="submit">Finish number setup</button></div></form>}
      {confirmDisconnect && <div className="subscription-banner"><p>Disconnect this gym from WhatsApp? Pending messages for this connection will be cancelled. Delivery history will be preserved.</p><div className="form-actions"><button className="secondary" disabled={busy} onClick={() => setConfirmDisconnect(false)}>Keep connected</button><button className="secondary danger" disabled={busy} onClick={() => void action("disconnect")}>Disconnect this gym</button></div></div>}
      <p>Connecting an account does not enable automatic messages. Your gym needs approved templates and member messaging permissions before reminders can be activated. WhatsApp usage charges follow your Meta account's billing setup.</p>
    </>}
  </section>;
}

export function AdminWhatsAppReadiness({ tenantId }: { tenantId: string }) {
  const [settings, setSettings] = useState<Readiness | null>(null);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await platformApiFetch(`/tenants/${tenantId}/whatsapp-readiness`);
      if (!response.ok) throw new Error(await responseMessage(response, "WhatsApp readiness unavailable"));
      setSettings(await response.json()); setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "WhatsApp readiness unavailable"); }
  }, [tenantId]);
  useEffect(() => { setSettings(null); void load(); }, [load]);
  return <section className="subscription-banner"><h3>Gym WhatsApp readiness</h3><p>{settings ? `${labels[settings.status] ?? settings.status} · ${settings.connection?.displayPhoneNumber ?? "No gym number connected"}` : "Loading WhatsApp readiness…"}</p><p>The gym Owner connects an account from WhatsApp settings.</p>{settings && !settings.platformReady && <p>Platform setup pending: {settings.setupPending.join(", ")}.</p>}{notice && <p role="status">{notice}</p>}<button className="secondary compact" onClick={() => void load()}>Refresh readiness</button></section>;
}
