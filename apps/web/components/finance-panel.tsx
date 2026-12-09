"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Download, LoaderCircle, Plus, WalletCards } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";

type Branch = { id: string; name: string };
type Expense = { id: string; branchId: string; category: string; description: string; vendor: string | null; vendorReference: string | null; note: string | null; amountMinor: number; status: "UNPAID" | "PAID" | "VOID"; incurredAt: string; dueAt: string | null; paidAt: string | null; paymentMethod: string | null; voidReason: string | null; branch: { name: string } };
type Summary = { collectedMinor: number; paidExpensesMinor: number; estimatedSurplusMinor: number; estimatedOperatingMarginPercent: number | null; unpaidExpensesMinor: number; unpaidExpenseCount: number; categoryTotals: Record<string, number>; trend: { label: string; collectedMinor: number; paidExpensesMinor: number; surplusMinor: number }[] };
const categories = ["RENT", "SALARIES", "UTILITIES", "EQUIPMENT", "MAINTENANCE", "MARKETING", "SOFTWARE", "SUPPLIES", "VOUCHERS", "OTHER"];
const categoryLabel = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const inputDate = (value: string) => value.slice(0, 10);

export function FinancePanel({ branches, currency, canManage, onNotice }: { branches: Branch[]; currency: string; canManage: boolean; onNotice: (message: string) => void }) {
  const today = new Date();
  const [from, setFrom] = useState(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`);
  const [to, setTo] = useState(today.toISOString().slice(0, 10));
  const [branchId, setBranchId] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const params = useMemo(() => { const query = new URLSearchParams({ from, to, page: String(page), pageSize: "50" }); if (branchId) query.set("branchId", branchId); return query.toString(); }, [from, to, branchId, page]);
  const money = useCallback((minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100), [currency]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const [summaryResponse, expensesResponse] = await Promise.all([apiFetch(`/finance/summary?${params}`), apiFetch(`/expenses?${params}`)]);
    if (!summaryResponse.ok || !expensesResponse.ok) {
      setError(await responseMessage(!summaryResponse.ok ? summaryResponse : expensesResponse, "Could not load finance data"));
      setSummary(null); setExpenses([]); setExpenseTotal(0);
    } else {
      setSummary(await summaryResponse.json());
      const result = await expensesResponse.json(); setExpenses(result.items); setExpenseTotal(result.total);
    }
    setLoading(false);
  }, [params]);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    const form = new FormData(event.currentTarget);
    const amount = Number(form.get("amount"));
    const payload = {
      branchId: String(form.get("branchId")), category: String(form.get("category")), description: String(form.get("description")),
      vendor: String(form.get("vendor") ?? "") || undefined, vendorReference: String(form.get("vendorReference") ?? "") || undefined,
      note: String(form.get("note") ?? "") || undefined, amountMinor: Math.round(amount * 100), incurredAt: String(form.get("incurredAt")),
      dueAt: String(form.get("dueAt") ?? "") || undefined,
    };
    const response = await apiFetch(editing ? `/expenses/${editing.id}` : "/expenses", { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) });
    setSaving(false);
    if (!response.ok) { onNotice(await responseMessage(response, "Could not save expense")); return; }
    setFormOpen(false); setEditing(null); onNotice(editing ? "Expense updated" : "Expense recorded"); await load();
  }

  async function markPaid(item: Expense) {
    const method = window.prompt("Payment method: CASH, CARD, UPI, BANK_TRANSFER, ONLINE, or OTHER", "BANK_TRANSFER");
    if (!method) return;
    const response = await apiFetch(`/expenses/${item.id}/paid`, { method: "POST", body: JSON.stringify({ paymentMethod: method.toUpperCase() }) });
    if (!response.ok) { onNotice(await responseMessage(response, "Could not mark expense paid")); return; }
    onNotice("Expense marked paid"); await load();
  }

  async function voidExpense(item: Expense) {
    const reason = window.prompt("Reason for voiding this expense:");
    if (!reason?.trim()) return;
    const response = await apiFetch(`/expenses/${item.id}/void`, { method: "POST", body: JSON.stringify({ reason }) });
    if (!response.ok) { onNotice(await responseMessage(response, "Could not void expense")); return; }
    onNotice("Expense voided; history retained"); await load();
  }

  async function download() {
    setDownloading(true); const response = await apiFetch(`/expenses/export?${params}`);
    if (!response.ok) { onNotice(await responseMessage(response, "Could not export expenses")); setDownloading(false); return; }
    const url = URL.createObjectURL(await response.blob()); const anchor = document.createElement("a"); anchor.href = url;
    anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "expenses.csv"; anchor.click(); URL.revokeObjectURL(url); setDownloading(false);
  }

  const maximum = Math.max(1, ...Object.values(summary?.categoryTotals ?? {}));
  const categoryItems = categories.map((category) => ({ category, amount: summary?.categoryTotals[category] ?? 0 })).filter((item) => item.amount > 0);
  return <div className="finance-page">
    <section className="reports-topbar">
      <div><span className="eyebrow">GYM FINANCE</span><h2>Finance</h2><small>Cash-basis operational estimate · not formal accounts or tax reporting</small></div>
      <div className="report-filters"><label><span>From</span><input type="date" value={from} max={to} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></label><label><span>To</span><input type="date" value={to} min={from} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></label><label><span>Branch</span><select value={branchId} onChange={(event) => { setBranchId(event.target.value); setPage(1); }}><option value="">All accessible branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label></div>
      <div className="finance-actions"><button className="secondary" onClick={() => void download()} disabled={loading || downloading}><Download size={16} />{downloading ? "Preparing" : "Export CSV"}</button>{canManage && <button className="primary" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={16} /> Add expense</button>}</div>
    </section>
    <p className="finance-disclaimer">Estimated surplus = captured payments less paid expenses for the selected payment dates. Reversed/refunded payments are excluded. Tax allocation and partial refunds aren’t included. Unpaid expenses are shown separately.</p>
    {loading ? <div className="report-state"><LoaderCircle className="spin" size={22} /> Loading finance</div> : error ? <div className="report-state error-state"><strong>Finance unavailable</strong><span>{error}</span><button className="secondary compact" onClick={() => void load()}>Try again</button></div> : summary && <>
      <section className="report-metrics"><article><span>Collected payments</span><strong>{money(summary.collectedMinor)}</strong><small>Captured in selected dates</small></article><article><span>Paid expenses</span><strong>{money(summary.paidExpensesMinor)}</strong><small>Paid in selected dates</small></article><article><span>Estimated surplus</span><strong>{money(summary.estimatedSurplusMinor)}</strong><small>Cash estimate before tax allocation</small></article><article><span>Operating margin</span><strong>{summary.estimatedOperatingMarginPercent === null ? "—" : `${summary.estimatedOperatingMarginPercent}%`}</strong><small>Surplus ÷ collected payments</small></article></section>
      <section className="finance-unpaid"><WalletCards size={18} /><div><strong>Unpaid expenses: {money(summary.unpaidExpensesMinor)}</strong><small>{summary.unpaidExpenseCount} outstanding item(s) incurred in this period; excluded from estimated surplus.</small></div></section>
      <div className="report-grid equal"><section className="report-section"><div className="section-heading"><div><span className="eyebrow">COST MIX</span><h3>Paid expenses by category</h3></div></div><div className="distribution-list">{categoryItems.map(({ category, amount }) => <div key={category}><span>{categoryLabel(category)}</span><i><b style={{ width: `${Math.max(3, amount / maximum * 100)}%` }} /></i><strong>{money(amount)}</strong></div>)}{!categoryItems.length && <p className="empty-block">No paid expenses in this period.</p>}</div></section>
      <section className="report-section"><div className="section-heading"><div><span className="eyebrow">MONTHLY CASH FLOW</span><h3>Collections and expenses</h3></div></div><div className="finance-trend">{summary.trend.map((item) => <div key={item.label}><strong>{item.label}</strong><span>Collected {money(item.collectedMinor)}</span><span>Expenses {money(item.paidExpensesMinor)}</span><b>{money(item.surplusMinor)}</b></div>)}{!summary.trend.length && <p className="empty-block">No collections or paid expenses in this period.</p>}</div></section></div>
      <section className="report-section"><div className="section-heading"><div><span className="eyebrow">EXPENSE LEDGER</span><h3>Expenses</h3></div><small>{expenseTotal} total · page {page} · filtered by expense date</small></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Branch</th><th>Category</th><th>Status</th><th className="number">Amount</th>{canManage && <th>Actions</th>}</tr></thead><tbody>{expenses.map((item) => <tr key={item.id}><td>{new Date(item.incurredAt).toLocaleDateString("en-IN")}</td><td><strong>{item.description}</strong><small>{item.vendor ?? item.note ?? ""}{item.voidReason ? ` · Void: ${item.voidReason}` : ""}</small></td><td>{item.branch.name}</td><td>{categoryLabel(item.category)}</td><td><span className={`status ${item.status.toLowerCase()}`}>{item.status.toLowerCase()}</span></td><td className="number">{money(item.amountMinor)}</td>{canManage && <td className="finance-row-actions">{item.status === "UNPAID" && <><button className="secondary compact" onClick={() => { setEditing(item); setFormOpen(true); }}>Edit</button><button className="secondary compact" onClick={() => void markPaid(item)}>Mark paid</button></>}{item.status !== "VOID" && <button className="secondary compact" onClick={() => void voidExpense(item)}>Void</button>}</td>}</tr>)}{!expenses.length && <tr><td colSpan={canManage ? 7 : 6} className="empty">No expenses in this period.</td></tr>}</tbody></table></div><div className="finance-pagination"><button className="secondary compact" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>{expenses.length ? (page - 1) * 50 + 1 : 0}–{Math.min(page * 50, expenseTotal)} of {expenseTotal}</span><button className="secondary compact" disabled={page * 50 >= expenseTotal} onClick={() => setPage((value) => value + 1)}>Next</button></div></section>
    </>}
    {formOpen && <div className="modal-backdrop" role="presentation" onMouseDown={() => { setFormOpen(false); setEditing(null); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="expense-title" onMouseDown={(event) => event.stopPropagation()}><div className="modal-title"><div><span className="eyebrow">FINANCE LEDGER</span><h2 id="expense-title">{editing ? "Edit unpaid expense" : "Add expense"}</h2></div><button className="icon-button" onClick={() => { setFormOpen(false); setEditing(null); }} aria-label="Close">×</button></div><form onSubmit={submit}>
      <label>Description<input name="description" required maxLength={160} defaultValue={editing?.description ?? ""} /></label><label>Category<select name="category" defaultValue={editing?.category ?? "RENT"}>{categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}</select></label>
      <label>Amount ({currency})<input name="amount" type="number" required min="0.01" step="0.01" defaultValue={editing ? (editing.amountMinor / 100).toFixed(2) : ""} /></label><label>Branch<select name="branchId" required defaultValue={editing?.branchId ?? branches[0]?.id}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Expense date<input name="incurredAt" type="date" required defaultValue={editing ? inputDate(editing.incurredAt) : new Date().toISOString().slice(0, 10)} /></label><label>Due date<input name="dueAt" type="date" defaultValue={editing?.dueAt ? inputDate(editing.dueAt) : ""} /></label>
      <label>Vendor<input name="vendor" maxLength={160} defaultValue={editing?.vendor ?? ""} /></label><label>Reference<input name="vendorReference" maxLength={120} defaultValue={editing?.vendorReference ?? ""} /></label><label className="full">Note<textarea name="note" maxLength={1000} defaultValue={editing?.note ?? ""} /></label>
      <div className="form-actions full"><button type="button" className="secondary" onClick={() => { setFormOpen(false); setEditing(null); }}>Cancel</button><button type="submit" className="primary" disabled={saving}>{saving ? "Saving…" : "Save unpaid expense"}</button></div>
    </form></div></div>}
  </div>;
}
