"use client";

import { FormEvent, useEffect, useState } from "react";
import { Paintbrush, Save } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";

const colors = [
  { value: "#D9F25F", label: "Lime" },
  { value: "#70D6A5", label: "Mint" },
  { value: "#68B7F8", label: "Sky blue" },
  { value: "#FFB86B", label: "Amber" },
  { value: "#C4A1FF", label: "Lavender" },
];

export function BrandingPanel({ initialName, initialColor, onUpdated }: { initialName: string; initialColor: string; onUpdated: (name: string, color: string) => void }) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => { setName(initialName); setColor(initialColor); }, [initialName, initialColor]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    const response = await apiFetch("/setup/branding", { method: "PATCH", body: JSON.stringify({ brandName: name, brandColor: color }) });
    if (!response.ok) setNotice(await responseMessage(response, "Could not save workspace branding"));
    else {
      const updated = await response.json();
      setName(updated.brandName); setColor(updated.brandColor); onUpdated(updated.brandName, updated.brandColor);
      setNotice("Workspace branding saved");
    }
    setBusy(false);
  }

  return <div className="branding-workspace">
    <section className="workspace branding-intro"><div><span className="eyebrow">WORKSPACE IDENTITY</span><h2>Gym branding</h2><p>Set the name and accent color your staff and members see for this gym.</p></div></section>
    <section className="workspace branding-editor">
      <div className="branding-preview" style={{ "--gym-brand-color": color } as React.CSSProperties}>
        <span className="brand-mark">{name.trim().charAt(0).toUpperCase() || "G"}</span>
        <div><strong>{name || "Your gym"}</strong><small>Gym Growth OS workspace</small></div>
      </div>
      <form className="branding-form" onSubmit={save}>
        <label>Gym display name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Brand accent color<select value={color} onChange={(event) => setColor(event.target.value)}>{colors.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <small>The gym name appears in the workspace and login after its workspace slug is entered. Logo uploads can be added when secure file storage is configured.</small>
        {notice && <div className="branding-notice" role="status">{notice}</div>}
        <button className="primary" disabled={busy}><Save size={16} />{busy ? "Saving..." : "Save branding"}</button>
      </form>
    </section>
    <section className="workspace branding-platform"><Paintbrush size={18} /><p><strong>Gym Growth OS</strong> remains the SaaS platform identity. This setting changes only this gym tenant.</p></section>
  </div>;
}
