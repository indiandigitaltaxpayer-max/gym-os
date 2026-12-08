"use client";

import { useCallback, useEffect, useState } from "react";
import { platformApiFetch, responseMessage } from "../lib/api";

type Plan = { code: string; name: string; months: number; subtotalMinor: number; isActive: boolean };
type Settings = { revision: number; taxRateBps: number | null; plans: Plan[] };
const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value / 100);

export function PlatformBillingSettings({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [gst, setGst] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const response = await platformApiFetch("/billing-settings");
      if (!response.ok) throw new Error(await responseMessage(response, "Could not load billing settings"));
      const data = await response.json() as Settings;
      setSettings(data); setGst(data.taxRateBps === null ? "" : String(data.taxRateBps / 100));
      setPrices(Object.fromEntries(data.plans.map(p => [p.code, String(p.subtotalMinor / 100)])));
      setFormKey(key => key + 1); setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load billing settings"); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(data: FormData) {
    if (!settings) return;
    setBusy(true); setNotice("");
    try {
      const body = { revision: settings.revision, taxRateBps: Math.round(Number(gst) * 100), plans: settings.plans.map(plan => ({ code: plan.code, name: String(data.get(`${plan.code}-name`) ?? "").trim(), subtotalMinor: Math.round(Number(prices[plan.code]) * 100), isActive: data.get(`${plan.code}-active`) === "on" })) };
      const response = await platformApiFetch("/billing-settings", { method: "PUT", body: JSON.stringify(body) });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not save billing settings"));
      const result = await response.json() as Settings;
      setSettings(result); setNotice("Plans and GST saved. New subscription purchases use these settings."); onSaved();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save billing settings"); }
    finally { setBusy(false); }
  }

  return <section className="workspace platform-billing-settings">
    <div className="section-heading"><div><span className="eyebrow">PLATFORM SUBSCRIPTIONS</span><h2>Plans &amp; GST</h2></div><button className="secondary compact" disabled={busy} onClick={() => void load()}>Reload saved settings</button></div>
    <p>Set the INR prices gyms pay for Gym Growth OS. Prices exclude GST. Existing payment links and paid periods retain their original terms.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {!settings ? <p>{busy ? "Loading billing settings…" : "Settings unavailable. Reload to retry."}</p> : <form key={formKey} action={save}>
      <fieldset disabled={busy}>
        <label className="platform-gst-field">Platform GST (%)<input name="gst" type="number" min="0" max="100" step="0.01" required value={gst} onChange={event => setGst(event.target.value)} placeholder="Enter the applicable rate" /></label>
        {settings.taxRateBps === null && <p>GST has not been configured. Subscription checkout remains unavailable until these settings are saved.</p>}
        <p>Enter 0 explicitly if the reviewed applicable rate is zero.</p>
        <div className="table-wrap"><table><thead><tr><th>Plan</th><th>Billing interval</th><th>Price excluding GST (₹)</th><th>GST / Total</th><th>Available for purchase</th></tr></thead><tbody>
          {settings.plans.map(plan => {
            const subtotal = Math.round(Number(prices[plan.code]) * 100);
            const tax = Math.round(subtotal * Number(gst) / 100);
            return <tr key={plan.code}>
              <td><label><span className="sr-only">{plan.code} name</span><input name={`${plan.code}-name`} defaultValue={plan.name} required maxLength={80} /></label></td>
              <td>{plan.months} {plan.months === 1 ? "month" : "months"}</td>
              <td><label><span className="sr-only">{plan.code} price excluding GST</span><input name={`${plan.code}-price`} type="number" required min="0.01" max="1000000" step="0.01" value={prices[plan.code] ?? ""} onChange={event => setPrices(current => ({ ...current, [plan.code]: event.target.value }))} /></label></td>
              <td>{gst === "" || !Number.isFinite(subtotal) ? "Enter price and GST" : <>{money(tax)}<small>Total {money(subtotal + tax)}</small></>}</td>
              <td><label className="platform-plan-active"><input name={`${plan.code}-active`} type="checkbox" defaultChecked={plan.isActive} /> Active</label></td>
            </tr>;
          })}
        </tbody></table></div>
        <div className="form-actions"><button className="primary" disabled={busy}>{busy ? "Saving…" : "Save plans & GST"}</button></div>
      </fieldset>
    </form>}
  </section>;
}
