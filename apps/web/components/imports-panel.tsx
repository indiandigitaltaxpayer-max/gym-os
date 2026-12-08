"use client";

import { ChangeEvent, useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileUp, LoaderCircle, RotateCcw, Upload, X } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";

type ImportKind = "plans" | "members" | "memberships" | "dues";
type Preview = { fileName: string; kind: string; totalRows: number; validRows: number; errorCount: number; errors: { row: number; field: string; message: string }[]; sample: Record<string, string>[]; canImport: boolean };
type Batch = { id: string; kind: string; sourceFileName: string; totalRows: number; importedRows: number; createdAt: string; createdBy: { name: string; email: string } };
type Lookup = { branches: { code: string; name: string; isActive: boolean }[]; plans: { name: string; isActive: boolean }[] };

const imports: { key: ImportKind; title: string; summary: string; headers: string[]; required: string[]; sample: string[] }[] = [
  { key: "plans", title: "1. Membership plans", summary: "Plan names, duration, price, and tax rate.", headers: ["plan_name", "duration_days", "price", "tax_rate_percent", "description"], required: ["plan_name", "duration_days", "price"], sample: ["12 Month", "365", "12000.00", "0", "Annual membership"] },
  { key: "members", title: "2. Members", summary: "Profiles tied to an existing branch code.", headers: ["member_number", "first_name", "last_name", "phone", "email", "branch_code", "joined_at", "date_of_birth", "gender", "height_cm", "weight_kg", "emergency_name", "emergency_phone", "address", "source"], required: ["member_number", "first_name", "last_name", "phone", "branch_code"], sample: ["PUL-000123", "Athira", "UR", "+919876543210", "athira@example.com", "MAIN", "2026-01-01", "1994-05-22", "F", "165", "62.5", "Anu UR", "+919876543211", "Kochi", "Migration"] },
  { key: "memberships", title: "3. Memberships", summary: "Current member plan assignments and their original dates.", headers: ["member_number", "plan_name", "starts_at", "ends_at"], required: ["member_number", "plan_name", "starts_at", "ends_at"], sample: ["PUL-000123", "12 Month", "2026-01-01", "2026-12-31"] },
  { key: "dues", title: "4. Opening dues", summary: "Unpaid opening balances; no historical payments are fabricated.", headers: ["member_number", "amount", "due_at", "description"], required: ["member_number", "amount", "due_at", "description"], sample: ["PUL-000123", "1500.00", "2026-10-01", "Opening balance"] },
];

function csvEscape(value: string) { return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value; }

function parseCsv(text: string, expected: typeof imports[number]) {
  const records: string[][] = [];
  let record: string[] = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"' && field.length === 0) quoted = true;
    else if (character === ",") { record.push(field); field = ""; }
    else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      record.push(field); field = "";
      if (record.some((value) => value.trim())) records.push(record);
      record = [];
    } else field += character;
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
  record.push(field);
  if (record.some((value) => value.trim())) records.push(record);
  if (records.length < 2) throw new Error("Add a header row and at least one data row.");
  const headers = (records[0] ?? []).map((value, index) => (index === 0 ? value.replace(/^\uFEFF/, "") : value).trim().toLowerCase());
  if (headers.some((header) => !header) || new Set(headers).size !== headers.length) throw new Error("Headers must be present and unique.");
  const missing = expected.required.filter((header) => !headers.includes(header));
  const unknown = headers.filter((header) => !expected.headers.includes(header));
  if (missing.length || unknown.length) throw new Error([missing.length ? `Missing required columns: ${missing.join(", ")}.` : "", unknown.length ? `Unsupported columns: ${unknown.join(", ")}.` : "", "Download the matching template; column order may vary."].filter(Boolean).join(" "));
  const expectedLength = headers.length;
  const rows = records.slice(1).map((values, index) => {
    if (values.length !== expectedLength) throw new Error(`CSV row ${index + 2} has ${values.length} values; expected ${expectedLength}.`);
    return Object.fromEntries(headers.map((header, column) => [header, (values[column] ?? "").trim()]));
  });
  if (rows.length > 2000) throw new Error("Each CSV file can contain at most 2,000 data rows.");
  return rows;
}

export function ImportsPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const [kind, setKind] = useState<ImportKind>("plans");
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [requestKey, setRequestKey] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const active = imports.find((item) => item.key === kind)!;

  const loadHistory = useCallback(async () => {
    const response = await apiFetch("/imports/history");
    if (response.ok) setBatches(await response.json());
  }, []);
  useEffect(() => { void loadHistory(); }, [loadHistory]);
  useEffect(() => { void apiFetch("/setup").then(async (response) => { if (response.ok) setLookup(await response.json()); }); }, []);

  function downloadTemplate() {
    const csv = [active.headers, active.sample].map((record) => record.map(csvEscape).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `gym-os-${kind}-template.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    event.currentTarget.value = "";
    setError(""); setPreview(null); setRows([]); setRequestKey(""); setFileName(file.name);
    if (file.size > 5 * 1024 * 1024) { setError("CSV files must be 5 MB or smaller."); return; }
    try { const parsed = parseCsv(await file.text(), active); setRows(parsed); setRequestKey(crypto.randomUUID()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not read this CSV file."); }
  }

  async function runPreview() {
    if (!rows.length) return;
    setBusy(true); setError(""); setConfirm(false);
    const response = await apiFetch(`/imports/${kind}/preview`, { method: "POST", body: JSON.stringify({ fileName, rows }) });
    if (response.ok) setPreview(await response.json()); else setError(await responseMessage(response, "Could not validate this file."));
    setBusy(false);
  }

  async function executeImport() {
    if (!preview?.canImport || !requestKey) return;
    setBusy(true); setError("");
    const response = await apiFetch(`/imports/${kind}/execute`, { method: "POST", body: JSON.stringify({ fileName, rows, idempotencyKey: requestKey }) });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string | string[]; errors?: Preview["errors"] } | null;
      setError(Array.isArray(body?.errors) ? body.errors.map((item) => `Row ${item.row} · ${item.field}: ${item.message}`).join("\n") : Array.isArray(body?.message) ? body.message.join(". ") : body?.message ?? "Import failed. No records were changed.");
      setBusy(false); setConfirm(false); return;
    }
    const result = await response.json();
    setConfirm(false); setPreview(null); setRows([]); setFileName(""); setRequestKey("");
    onNotice(result.alreadyImported ? "This import was already completed." : `${result.batch.importedRows} rows imported successfully.`);
    await loadHistory(); setBusy(false);
  }

  return <div className="imports-workspace">
    <section className="workspace import-intro"><div><span className="eyebrow">PILOT ONBOARDING</span><h2>Import gym data</h2><p>Import each file in order. Use the template column names; columns may be reordered. A file is applied only after every row passes validation.</p></div></section>
    <section className="workspace import-wizard">
      <div className="import-steps" role="tablist" aria-label="Import data type">{imports.map((item) => <button key={item.key} role="tab" aria-selected={kind === item.key} className={kind === item.key ? "active" : ""} onClick={() => { setKind(item.key); setRows([]); setFileName(""); setPreview(null); setError(""); setRequestKey(""); }}>{item.title}</button>)}</div>
      <div className="import-content">
        <div className="section-heading"><div><span className="eyebrow">{active.title}</span><h2>{active.summary}</h2></div><button className="secondary" onClick={downloadTemplate}><Download size={16} /> Download template</button></div>
        <p className="import-fields"><strong>Expected columns:</strong> {active.headers.join(", ")}</p>
        {kind === "members" && lookup && <p className="import-context"><strong>Branch codes:</strong> {lookup.branches.filter((branch) => branch.isActive).map((branch) => `${branch.code} (${branch.name})`).join(" · ") || "No active branches"}</p>}
        {kind === "memberships" && lookup && <p className="import-context"><strong>Active plan names:</strong> {lookup.plans.filter((plan) => plan.isActive).map((plan) => plan.name).join(" · ") || "Import membership plans first"}</p>}
        {kind === "plans" && <p className="import-context">Leave <code>tax_rate_percent</code> blank or enter <code>0</code> when no tax applies. Prices are entered in the gym currency.</p>}
        {kind === "memberships" && <p className="import-context">Membership rows must reference member numbers already imported. Expired memberships are not included in this current-membership import.</p>}
        {kind === "dues" && <p className="import-context">Each row creates one open invoice for the member's home branch. Do not include payments that were already collected.</p>}
        <div className="import-file-row"><label className="secondary import-file-button"><FileUp size={17} /> Choose CSV<input type="file" accept=".csv,text/csv" onChange={(event) => void selectFile(event)} /></label>{fileName && <span>{fileName} · {rows.length} data rows</span>}</div>
        {error && <pre className="import-error" role="alert"><AlertCircle size={16} />{error}</pre>}
        {rows.length > 0 && !preview && <div className="form-actions"><button className="primary" disabled={busy} onClick={() => void runPreview()}>{busy ? <LoaderCircle className="spin" size={16} /> : <CheckCircle2 size={16} />} Preview and validate</button></div>}
        {preview && <section className="import-preview"><div className="import-summary"><span><strong>{preview.totalRows}</strong><small>Total rows</small></span><span><strong>{preview.validRows}</strong><small>Valid rows</small></span><span className={preview.errorCount ? "has-errors" : ""}><strong>{preview.errorCount}</strong><small>Row errors</small></span></div><div className="table-wrap import-sample"><table><thead><tr><th>CSV row</th>{active.headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{preview.sample.slice(0, 5).map((item, index) => <tr key={index}><td>{index + 2}</td>{active.headers.map((header) => <td key={header}>{item[header] || "-"}</td>)}</tr>)}</tbody></table></div>{preview.errors.length > 0 && <div className="table-wrap import-error-table"><table><thead><tr><th>CSV row</th><th>Field</th><th>Issue</th></tr></thead><tbody>{preview.errors.map((item, index) => <tr key={`${item.row}-${item.field}-${index}`}><td>{item.row}</td><td>{item.field}</td><td>{item.message}</td></tr>)}</tbody></table></div>}{preview.canImport && <p className="import-ready"><CheckCircle2 size={16} /> All rows passed. No records have been written yet.</p>}<div className="form-actions"><button className="secondary" disabled={busy} onClick={() => { setPreview(null); setError(""); }}><RotateCcw size={15} /> Choose another file</button>{preview.canImport && <button className="primary" disabled={busy} onClick={() => setConfirm(true)}><Upload size={16} /> Import {preview.totalRows} rows</button>}</div></section>}
      </div>
    </section>
    <section className="workspace import-history"><div className="section-heading"><div><span className="eyebrow">AUDIT TRAIL</span><h2>Recent imports</h2></div></div><div className="table-wrap"><table><thead><tr><th>File</th><th>Type</th><th>Rows</th><th>Imported by</th><th>Date</th></tr></thead><tbody>{batches.map((batch) => <tr key={batch.id}><td><strong>{batch.sourceFileName}</strong></td><td>{batch.kind.toLowerCase().replaceAll("_", " ")}</td><td>{batch.importedRows} / {batch.totalRows}</td><td>{batch.createdBy.name}</td><td>{new Date(batch.createdAt).toLocaleString("en-IN")}</td></tr>)}{!batches.length && <tr><td className="empty" colSpan={5}>No imports recorded.</td></tr>}</tbody></table></div></section>
    {confirm && <div className="modal-backdrop" onMouseDown={() => setConfirm(false)}><div className="modal small-modal import-confirm-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><div className="modal-title"><div><span className="eyebrow">CONFIRM IMPORT</span><h2>Import {preview?.totalRows} rows?</h2></div><button className="icon-button" aria-label="Close" onClick={() => setConfirm(false)}><X size={18} /></button></div><p>This adds {active.title.toLowerCase()} from <strong>{fileName}</strong>. The import is recorded in history and cannot be rolled back from this screen.</p><div className="form-actions"><button className="secondary" onClick={() => setConfirm(false)}>Cancel</button><button className="primary" disabled={busy} onClick={() => void executeImport()}>{busy ? "Importing..." : "Confirm import"}</button></div></div></div>}
  </div>;
}
