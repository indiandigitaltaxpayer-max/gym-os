"use client";
import { createContext, useContext, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch, platformApiFetch, responseMessage } from "../lib/api";
import { openSubscriptionCheckout } from "../lib/subscription-checkout";

type Summary = { billingRevision: number; access: string; trialEndsAt: string | null; paidUntil: string | null; overrideUntil: string | null; taxRateBps: number | null; plans: { name: string; code: string; months: number; subtotalMinor: number; taxMinor: number | null }[] };
const money = (minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(minor / 100);

const SubscriptionContext = createContext<{ trial: boolean; renderPanel: (showPlans: boolean) => ReactNode } | null>(null);

export function SubscriptionPanel({ trialOnly = false }: { trialOnly?: boolean }) {
  const subscription = useContext(SubscriptionContext);
  if (!subscription || (trialOnly && !subscription.trial)) return null;
  return <>{!trialOnly && <div className="section-heading"><div><span className="eyebrow">GYM GROWTH OS</span><h2>Platform subscription</h2></div></div>}{subscription.renderPanel(!trialOnly)}</>;
}

export function SubscriptionAccess({ owner, logout, onAccessRestored, children }: { owner: boolean; logout: () => void; onAccessRestored: () => void; children: ReactNode }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const previousAccess = useRef<string | null>(null);
  const restored = useRef(onAccessRestored);
  restored.current = onAccessRestored;
  const [expanded, setExpanded] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await apiFetch("/subscription");
      if (response.ok) {
        const next = await response.json() as Summary;
        const shouldReload = previousAccess.current === null || previousAccess.current === "PAYMENT_REQUIRED" || previousAccess.current !== next.access;
        previousAccess.current = next.access;
        setSummary(next);
        if (next.access !== "PAYMENT_REQUIRED" && shouldReload) restored.current();
        return next;
      }
      else { setSummary(null); setNotice(await responseMessage(response, "Could not check subscription")); }
    } catch { setSummary(null); setNotice("Could not check subscription. Please retry."); }
    finally { setRefreshing(false); }
  }, []);
  useEffect(() => { void load(); const timer = setInterval(() => void load(), 30000); const refresh = () => void load(); window.addEventListener("focus", refresh); return () => { clearInterval(timer); window.removeEventListener("focus", refresh); }; }, [load]);
  async function pay(plan: string) {
    setBusy(true); setNotice("Opening secure checkout…");
    try {
      const response = await apiFetch("/subscription/payment", { method: "POST", body: JSON.stringify({ plan, revision: summary?.billingRevision }) });
      if (response.ok) {
        const result = await response.json();
        const outcome = await openSubscriptionCheckout(result.url);
        if (outcome === "paid") {
          const next = await load();
          setExpanded(false);
          setNotice(next && next.access !== "PAYMENT_REQUIRED" ? "Payment confirmed. Workspace access is active." : "Payment confirmed. Refresh access to reload your workspace.");
        } else setNotice("Checkout closed. You can pay when ready.");
      }
      else setNotice(await responseMessage(response, "Could not start payment"));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not start payment. Please retry."); }
    finally { setBusy(false); }
  }
  const blocked = !summary || summary.access === "PAYMENT_REQUIRED";
  const renderPanel = (showPlans: boolean) => <section className="subscription-banner">
    <strong>{summary ? `Platform subscription: ${summary.access.replaceAll("_", " ").toLowerCase()}` : "Checking platform subscription…"}</strong>
    {summary && <span> Trial ends: {summary.trialEndsAt ? new Date(summary.trialEndsAt).toLocaleString("en-IN") : "—"}. Paid until: {summary.paidUntil ? new Date(summary.paidUntil).toLocaleString("en-IN") : "—"}. Payment grace until: {summary.overrideUntil ? new Date(summary.overrideUntil).toLocaleString("en-IN") : "Not granted"}.</span>}
    {blocked && <p>Workspace access requires an active trial, paid subscription, or Platform Admin approval. {owner ? "Choose a plan below to pay." : "Ask your gym Owner to pay or contact support."}</p>}
    {owner && summary && !showPlans && <button className="secondary compact" onClick={() => setExpanded(!expanded)}>Subscription plans</button>}
    {owner && summary && (showPlans || blocked || expanded) && <div className="subscription-plans">{summary.plans.map(plan => <div key={plan.code}><strong>{plan.name}</strong><p>{plan.months} {plan.months === 1 ? "month" : "months"}</p><p>{money(plan.subtotalMinor)} + GST</p><p>{plan.taxMinor === null ? "Tax configuration pending" : `GST ${money(plan.taxMinor)} · Total ${money(plan.subtotalMinor + plan.taxMinor)}`}</p><button className="primary" disabled={busy || summary.taxRateBps === null} onClick={() => void pay(plan.code)}>Pay with Razorpay</button></div>)}</div>}
    {notice && <p role="alert">{notice}</p>}
    <button className="secondary compact" disabled={busy || refreshing} onClick={() => { void load().then(next => { if (next) { if (next.access !== "PAYMENT_REQUIRED") restored.current(); setNotice(next.access === "PAYMENT_REQUIRED" ? "Payment is still awaiting confirmation." : "Access refreshed. Your workspace is active."); } }); }}>{refreshing ? "Refreshing…" : "Refresh access"}</button>
    {blocked && <button className="secondary compact" onClick={logout}>Sign out</button>}
  </section>;
  return <SubscriptionContext.Provider value={owner ? { trial: summary?.access === "TRIAL", renderPanel } : null}>{blocked ? renderPanel(true) : children}</SubscriptionContext.Provider>;
}

export function AdminSubscription({ tenantId }: { tenantId: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const response = await platformApiFetch(`/tenants/${tenantId}/subscription`); if (response.ok) setSummary(await response.json()); else setNotice(await responseMessage(response, "Could not load subscription")); }, [tenantId]);
  useEffect(() => { setSummary(null); setNotice(""); void load(); }, [load]);
  async function extend(data: FormData) {
    setBusy(true);
    try {
      const response = await platformApiFetch(`/tenants/${tenantId}/subscription/extension`, { method: "POST", body: JSON.stringify({ days: Number(data.get("days")), reason: data.get("reason") }) });
      if (response.ok) { setNotice("Access extension saved and audited."); await load(); }
      else setNotice(await responseMessage(response, "Could not extend access"));
    } catch { setNotice("Could not extend access. Please retry."); }
    finally { setBusy(false); }
  }
  return <section className="subscription-banner"><h3>Platform subscription</h3><p>{summary?.access.replaceAll("_", " ")} · Trial ends {summary?.trialEndsAt ? new Date(summary.trialEndsAt).toLocaleString("en-IN") : "—"} · Paid until {summary?.paidUntil ? new Date(summary.paidUntil).toLocaleString("en-IN") : "—"} · Payment grace until {summary?.overrideUntil ? new Date(summary.overrideUntil).toLocaleString("en-IN") : "Not granted"}</p><form action={extend}><label>Additional access days from now<input name="days" type="number" min="1" max="365" required /></label><label>Approval reason<input name="reason" maxLength={500} required /></label><button className="primary" disabled={busy}>Approve temporary access</button></form>{notice && <p role="status">{notice}</p>}</section>;
}
