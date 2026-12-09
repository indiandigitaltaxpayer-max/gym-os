"use client";

import { useState } from "react";
import { GymLogo } from "./gym-logo";
import { accentTextColor } from "../lib/gym-branding";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";

type Props = { invitationToken?: string; onAuthenticated: () => Promise<void> };

export function LoginScreen({ invitationToken, onAuthenticated }: Props) {
  const [workspace, setWorkspace] = useState("");
  const [workspaceBrand, setWorkspaceBrand] = useState<{ brandName: string; brandColor: string; brandTheme: string; brandLogoDataUrl: string | null } | null>(null);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function loadWorkspaceBrand() {
    const slug = workspace.trim().toLowerCase();
    setWorkspaceBrand(null);
    if (!slug) return;
    const response = await apiFetch(`/auth/branding?workspace=${encodeURIComponent(slug)}`, {}, false);
    if (response.ok) setWorkspaceBrand(await response.json());
  }

  async function login(formData: FormData) {
    setBusy(true); setError("");
    try {
      const response = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(formData)),
      }, false);
      if (!response.ok) setError(await responseMessage(response, "Could not sign in"));
      else await onAuthenticated();
    } catch { setError("Could not reach the server. Please try again."); }
    finally { setBusy(false); }
  }

  async function acceptInvitation(formData: FormData) {
    setBusy(true); setError("");
    const response = await apiFetch("/auth/accept-invitation", {
      method: "POST",
      body: JSON.stringify({ token: invitationToken, password: formData.get("password") }),
    }, false);
    if (!response.ok) setError(await responseMessage(response, "Could not accept invitation"));
    else setAccepted(true);
    setBusy(false);
  }

  return <main className="auth-page" data-gym-theme={workspaceBrand?.brandTheme ?? "classic-red"} style={{ "--gym-brand-color": workspaceBrand?.brandColor ?? "#D41514", "--theme-accent-ink": accentTextColor(workspaceBrand?.brandColor ?? "#D41514") } as React.CSSProperties}>
    <section className="auth-panel">
      <div className="auth-brand"><img className="auth-gos-logo" src="/branding/gos-logo-outlined.png" alt="GOS" /><span>Gym Growth OS</span></div>
      <div className="auth-copy">
        {invitationToken && <span className="auth-icon"><ShieldCheck size={24} /></span>}
        <span className="eyebrow">{workspaceBrand?.brandName ?? "GYM GROWTH OS"}</span>
        <h1>{invitationToken && !accepted ? "Join your gym workspace" : "Welcome back"}</h1>
        <p>{invitationToken && !accepted ? "Create a secure password to activate your staff account." : "Sign in to manage members, payments, and today’s floor."}</p>
      </div>
      {error && <div className="auth-error">{error}</div>}
      {invitationToken && !accepted ? <form className="auth-form" action={acceptInvitation}>
        <label>Password<input name="password" type="password" required minLength={12} autoComplete="new-password" /></label>
        <small>Use at least 12 characters with uppercase, lowercase, and a number.</small>
        <button className="primary" disabled={busy}><KeyRound size={17} /> {busy ? "Activating..." : "Activate account"}</button>
      </form> : <form className="auth-form" action={login}>
        {accepted && <div className="auth-success">Account activated. Sign in to continue.</div>}
        <label>Gym workspace<input name="workspace" required value={workspace} onChange={(event) => { setWorkspace(event.target.value); setWorkspaceBrand(null); }} onBlur={() => void loadWorkspaceBrand()} placeholder="Enter your gym workspace" autoComplete="organization" /></label>
        {workspaceBrand && <div className="login-workspace-brand"><GymLogo name={workspaceBrand.brandName} logo={workspaceBrand.brandLogoDataUrl} /><strong>{workspaceBrand.brandName}</strong></div>}
        <label>Email<input name="email" type="email" required autoComplete="username" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        <button className="primary" disabled={busy}>{busy ? "Signing in..." : "Sign in"}<ArrowRight size={17} /></button>
      </form>}
      {!invitationToken && <a className="auth-back" href="/platform">Platform administration</a>}
    </section>
    <aside className="auth-aside"><div><span>BUILT FOR THE FLOOR</span><strong>Every rep.<br />Every member.<br /><em>Every day.</em></strong><p>Run a stronger gym from one focused workspace.</p><small>GYM GROWTH OS / OPERATIONS, ELEVATED</small></div></aside>
  </main>;
}
