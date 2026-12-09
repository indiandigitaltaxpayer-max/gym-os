"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, ArrowDown, ArrowUp, ClipboardList, Eye, Pencil, Plus, Save, X } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";
import { fieldTypes, type MemberField, type MemberFieldType } from "../lib/member-fields";
import { CustomFieldInputs } from "./custom-field-inputs";

export function MemberFieldsPanel() {
  const [fields, setFields] = useState<MemberField[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<MemberField | "new" | null>(null);
  const [archiving, setArchiving] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, unknown>>({});
  const active = fields.filter((field) => !field.archivedAt);
  const archived = fields.filter((field) => field.archivedAt);
  const load = useCallback(async () => {
    const response = await apiFetch("/member-fields?includeArchived=true");
    if (!response.ok) throw new Error(await responseMessage(response, "Could not load member fields"));
    setFields(await response.json());
  }, []);
  useEffect(() => { void load().catch((reason) => setError(reason instanceof Error ? reason.message : "Could not load fields")).finally(() => setLoading(false)); }, [load]);

  async function mutate(path: string, method: string, body?: unknown) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await apiFetch(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not update member fields"));
      await load(); setArchiving(null); setNotice("Member form updated");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update member fields"); }
    finally { setBusy(false); }
  }
  async function move(index: number, direction: number) {
    const ids = active.map((field) => field.id);
    const current = ids[index], next = ids[index + direction];
    if (!current || !next) return;
    [ids[index], ids[index + direction]] = [next, current];
    await mutate("/member-fields/order", "PATCH", { ids });
  }

  return <div className="member-fields-workspace">
    <div className="member-fields-intro"><div><span className="eyebrow">REGISTRATION SETTINGS</span><h2>Member form</h2><p>Collect the details that matter to your gym.</p></div><div className="member-fields-actions"><button className="secondary" disabled={!active.length || loading} onClick={() => setPreview((value) => !value)}><Eye size={16} />{preview ? "Hide preview" : "Preview form"}</button><button className="primary" disabled={busy || loading || active.length >= 20} onClick={() => setEditor("new")}><Plus size={16} />Add field</button></div></div>
    {error && <div role="alert" className="custom-form-notice">{error}<button type="button" className="secondary compact" disabled={busy} onClick={() => { setLoading(true); void load().then(() => setError("")).catch(() => {}).finally(() => setLoading(false)); }}>Reload fields</button></div>}
    {notice && <p role="status" className="custom-form-help">{notice}</p>}
    <section className="workspace member-fields-list"><div className="section-heading"><div><h3>Custom fields</h3><p>{active.length} of 20 active fields · Shown under Additional information</p></div><ClipboardList size={21} /></div>
      {loading ? <p className="empty-block">Loading fields...</p> : !active.length ? <div className="custom-fields-empty"><ClipboardList size={30} /><h3>Make your registration form your own</h3><p>Add fitness goals, preferred workout times, or other useful member details.</p><button className="secondary" onClick={() => setEditor("new")}><Plus size={16} />Add your first field</button></div> : <ol className="custom-fields-list">{active.map((field, index) => <li key={field.id}>
        <span className="custom-field-position">{String(index + 1).padStart(2, "0")}</span><div className="custom-field-summary"><strong>{field.label}</strong><small>{fieldTypes.find((type) => type.value === field.type)?.label} · {field.required ? "Required" : "Optional"}{field._count?.values ? ` · ${field._count.values} answers` : ""}</small>{field.type === "DROPDOWN" && <p>{field.options.join(" · ")}</p>}</div>
        <div className="custom-field-actions"><button className="icon-button" disabled={busy || index === 0} aria-label={`Move ${field.label} up`} onClick={() => void move(index, -1)}><ArrowUp size={16} /></button><button className="icon-button" disabled={busy || index === active.length - 1} aria-label={`Move ${field.label} down`} onClick={() => void move(index, 1)}><ArrowDown size={16} /></button><button className="icon-button" disabled={busy} aria-label={`Edit ${field.label}`} onClick={() => setEditor(field)}><Pencil size={16} /></button><button className="icon-button" disabled={busy} aria-label={`Archive ${field.label}`} onClick={() => setArchiving(field.id)}><Archive size={16} /></button></div>
        {archiving === field.id && <div className="custom-archive-confirm"><p>Archive “{field.label}”? It will leave new forms. Existing answers stay on member profiles.</p><button className="secondary compact" disabled={busy} onClick={() => setArchiving(null)}>Keep field</button><button className="secondary compact" disabled={busy} onClick={() => void mutate(`/member-fields/${field.id}/archive`, "POST")}><Archive size={14} />Archive field</button></div>}
      </li>)}</ol>}
    </section>
    {preview && <section className="workspace custom-fields-preview"><div className="section-heading"><div><span className="eyebrow">FORM PREVIEW</span><h3>Additional information</h3></div><span className="custom-preview-badge">Preview only</span></div><p className="custom-form-help">These fields appear after the standard member details. Preview answers are not saved.</p><div className="custom-fields-grid"><CustomFieldInputs fields={active} answers={previewAnswers} onChange={(id, value) => setPreviewAnswers((current) => ({ ...current, [id]: value }))} preview /></div></section>}
    {!!archived.length && <section className="workspace member-fields-archived"><button className="custom-archived-toggle" onClick={() => setShowArchived((value) => !value)} aria-expanded={showArchived}><Archive size={16} />Archived fields ({archived.length}) <span>{showArchived ? "Hide" : "Show"}</span></button>{showArchived && <ul>{archived.map((field) => <li key={field.id}><strong>{field.label}</strong><small>{fieldTypes.find((type) => type.value === field.type)?.label} · Historical answers preserved</small></li>)}</ul>}</section>}
    <p className="custom-form-help">Only Owners can manage fields. Staff with member-edit access can fill them in. Newly required fields do not block unrelated edits to older records.</p>
    {editor && <FieldEditor field={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} onSaved={async () => { setEditor(null); await load(); setNotice("Member form updated"); }} />}
  </div>;
}

function FieldEditor({ field, onClose, onSaved }: { field?: MemberField; onClose: () => void; onSaved: () => Promise<void> }) {
  const [label, setLabel] = useState(field?.label ?? "");
  const [type, setType] = useState<MemberFieldType>(field?.type ?? "TEXT");
  const [required, setRequired] = useState(field?.required ?? false);
  const [choices, setChoices] = useState(field?.options.join("\n") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, unknown>>({});
  const hasAnswers = !!field?._count?.values;
  const draft: MemberField = { id: "draft", label: label.trim() || "Your field label", type, required, options: choices.split("\n").map((option) => option.trim()).filter(Boolean), position: 0, archivedAt: null };
  return <div className="modal-backdrop" onMouseDown={() => { if (!busy) onClose(); }}><div className="modal custom-field-editor" role="dialog" aria-modal="true" aria-labelledby="field-editor-title" onMouseDown={(event) => event.stopPropagation()}>
    <div className="modal-title"><div><span className="eyebrow">MEMBER FORM</span><h2 id="field-editor-title">{field ? "Edit field" : "Add custom field"}</h2></div><button className="icon-button" disabled={busy} onClick={onClose} aria-label="Close"><X size={20} /></button></div>
    <form onSubmit={async (event) => {
      event.preventDefault(); if (busy) return; setBusy(true); setError("");
      try {
        const response = await apiFetch(field ? `/member-fields/${field.id}` : "/member-fields", { method: field ? "PATCH" : "POST", body: JSON.stringify({ label, type, required, options: type === "DROPDOWN" ? draft.options : [] }) });
        if (!response.ok) throw new Error(await responseMessage(response, "Could not save custom field"));
        await onSaved();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save custom field"); }
      finally { setBusy(false); }
    }}>
      <fieldset className="custom-field-editor-controls" disabled={busy}><label>Field label<input required maxLength={80} autoFocus value={label} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. Fitness goal" /></label><label>Field type<select disabled={hasAnswers} value={type} onChange={(event) => { setType(event.target.value as MemberFieldType); setPreviewAnswers({}); }}>{fieldTypes.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        {hasAnswers && <p className="custom-form-help">This field has answers. Its type is fixed to preserve those records.</p>}
        {type === "DROPDOWN" && <label>Dropdown choices<textarea required rows={5} maxLength={2500} value={choices} onChange={(event) => setChoices(event.target.value)} placeholder={"Weight loss\nStrength\nGeneral fitness"} /><small>One choice per line. Up to 30 choices.{hasAnswers ? " Keep existing choices; new choices can be added." : ""}</small></label>}
        <label className="custom-checkbox"><input type="checkbox" checked={required} onChange={(event) => setRequired(event.target.checked)} /><span>Required for new members</span></label>{type === "CHECKBOX" && required && <p className="custom-form-help">Members must check this box when it is required.</p>}
      </fieldset>
      <aside className="custom-field-draft"><span className="eyebrow">LIVE FIELD PREVIEW</span><CustomFieldInputs fields={[draft]} answers={previewAnswers} onChange={(id, value) => setPreviewAnswers({ [id]: value })} preview /></aside>
      {error && <div className="full custom-form-notice" role="alert">{error}</div>}
      <div className="form-actions full"><button className="secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy} type="submit"><Save size={16} />{busy ? "Saving..." : "Save field"}</button></div>
    </form>
  </div></div>;
}
