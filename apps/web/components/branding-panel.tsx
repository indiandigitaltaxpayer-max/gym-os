"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Check, Paintbrush, Save, Upload } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";
import { gymThemes, type GymBranding } from "../lib/gym-branding";
import { GymLogo } from "./gym-logo";

const colors = [
  { value: "#D41514", label: "Red" }, { value: "#FFB000", label: "Amber" }, { value: "#1769AA", label: "Ocean blue" },
  { value: "#D9F25F", label: "Lime" }, { value: "#70D6A5", label: "Mint" }, { value: "#68B7F8", label: "Sky blue" },
  { value: "#FFB86B", label: "Soft amber" }, { value: "#C4A1FF", label: "Lavender" },
];

export function BrandingPanel({ initialName, initialColor, initialTheme, initialLogo, onUpdated }: {
  initialName: string; initialColor: string; initialTheme: string; initialLogo: string | null;
  onUpdated: (branding: GymBranding) => void;
}) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [theme, setTheme] = useState(initialTheme);
  const [logo, setLogo] = useState(initialLogo);
  const [busy, setBusy] = useState(false);
  const [readingLogo, setReadingLogo] = useState(false);
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadRevision = useRef(0);

  useEffect(() => {
    setName(initialName); setColor(initialColor); setTheme(initialTheme); setLogo(initialLogo);
  }, [initialName, initialColor, initialTheme, initialLogo]);

  useEffect(() => () => { uploadRevision.current++; }, []);

  async function readLogo(file?: File) {
    if (!file) return;
    const revision = ++uploadRevision.current;
    setNotice(""); setReadingLogo(true);
    try {
      if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Choose a PNG or JPEG image up to 5 MB.");
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not prepare the logo.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        let prepared = canvas.toDataURL("image/png");
        if (prepared.length > 349550) {
          context.globalCompositeOperation = "destination-over"; context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height);
          prepared = canvas.toDataURL("image/jpeg", 0.85);
        }
        if (prepared.length > 349550) throw new Error("This image is too detailed. Choose a smaller logo.");
        if (revision === uploadRevision.current) setLogo(prepared);
      } finally { bitmap.close(); }
    } catch (error) { if (revision === uploadRevision.current) setNotice(error instanceof Error ? error.message : "Could not read this image."); }
    finally { if (revision === uploadRevision.current) setReadingLogo(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await apiFetch("/setup/branding", { method: "PATCH", body: JSON.stringify({ brandName: name, brandColor: color, brandTheme: theme, brandLogoDataUrl: logo }) });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not save workspace branding"));
      const updated: GymBranding = await response.json();
      setName(updated.brandName); setColor(updated.brandColor); setTheme(updated.brandTheme); setLogo(updated.brandLogoDataUrl);
      onUpdated(updated); setNotice("Workspace branding saved");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save workspace branding"); }
    finally { setBusy(false); }
  }

  return <div className="branding-workspace">
    <section className="branding-intro"><span className="eyebrow">MAKE IT YOURS</span><h2>Gym branding</h2><p>A familiar identity for your staff, from sign-in to the gym floor.</p></section>
      <form className="branding-form" onSubmit={save}>
        <fieldset disabled={busy || readingLogo} className="branding-fields">
          <section className="workspace branding-section">
            <div className="branding-section-heading"><span className="branding-step">01</span><div><h3>Gym identity</h3><p>The name and logo your team will recognize.</p></div></div>
            <div className="branding-identity-grid">
              <div className="branding-identity-fields">
                <label>Gym display name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
                <div className="branding-logo-field"><span className="branding-field-label">Gym logo</span>
                  <div className="branding-upload">
                    <div className="branding-upload-mark" style={{ "--gym-brand-color": color } as React.CSSProperties}><GymLogo name={name} logo={logo} /></div>
                    <div><div className="branding-upload-actions"><button type="button" className="secondary compact" onClick={() => fileInput.current?.click()}><Upload size={15} />{logo ? "Change logo" : "Upload logo"}</button>
                      {logo && <button type="button" className="branding-remove" onClick={() => { uploadRevision.current++; setLogo(null); if (fileInput.current) fileInput.current.value = ""; }}>Remove</button>}</div>
                      <small>PNG or JPEG · up to 5 MB</small><small>No logo? We’ll use your gym’s initial.</small>
                    </div>
                  </div>
                  <input hidden ref={fileInput} aria-label="Gym logo file" type="file" accept="image/png,image/jpeg" onChange={(event) => void readLogo(event.target.files?.[0])} />
                </div>
              </div>
              <aside className="branding-preview-card"><span className="branding-preview-label">IDENTITY PREVIEW</span><div className="branding-preview" style={{ "--gym-brand-color": color } as React.CSSProperties}>
                <GymLogo name={name} logo={logo} /><div><strong>{name || "Your gym"}</strong><small>Gym Growth OS workspace</small></div>
              </div><p>This is how your gym appears in its workspace.</p></aside>
            </div>
          </section>
          <section className="workspace branding-section">
            <div className="branding-section-heading"><span className="branding-step">02</span><div><h3>Workspace appearance</h3><p>Choose a theme, then fine-tune your accent color.</p></div></div>
            <fieldset className="theme-selector"><legend>Application theme</legend><div className="theme-options">{gymThemes.map((option) => <label key={option.id} className={`theme-option ${theme === option.id ? "selected" : ""}`}>
              <span className="theme-option-heading"><strong>{option.name}</strong><input type="radio" name="theme" value={option.id} checked={theme === option.id} onChange={() => { setTheme(option.id); setColor(option.accent); }} /></span>
              <span className="theme-sample" style={{ background: option.background }} aria-hidden="true"><i style={{ background: option.sidebar }}><b style={{ background: option.accent }} /><em /><em /><em /></i>
                <span className="theme-mini-content" style={{ color: option.id === "black-amber" ? "#f5f5f5" : "#1a1919" }}><strong>Overview</strong><span className="theme-mini-cards"><b style={{ background: option.accent }} /><b /><b /></span><span className="theme-mini-chart"><i style={{ background: option.accent }} /><i style={{ background: option.accent }} /><i style={{ background: option.accent }} /><i style={{ background: option.accent }} /></span></span>
              </span>
              <span className="theme-option-description">{option.description}</span><span className="theme-selection">{theme === option.id ? <><Check size={13} /> Selected</> : "Select theme"}</span>
            </label>)}</div></fieldset>
            <div className="branding-accent-row"><label>Brand accent color<div className="branding-accent-control"><span style={{ background: color }} /><select value={color} onChange={(event) => setColor(event.target.value)}>{colors.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div></label><p>Used for buttons, highlights and your gym’s initial badge.</p></div>
          </section>
        </fieldset>
        {notice && <div className="branding-notice" role="status">{notice}</div>}
        <footer className="branding-savebar"><p>Changes apply to this gym after saving.</p><button className="primary" disabled={busy || readingLogo}><Save size={16} />{readingLogo ? "Preparing logo..." : busy ? "Saving..." : "Save branding"}</button></footer>
      </form>
    <section className="branding-platform"><Paintbrush size={16} /><p>Your gym’s identity sits within the <strong>Gym Growth OS</strong> platform.</p></section>
  </div>;
}
