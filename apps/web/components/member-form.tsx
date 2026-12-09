"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";
import { MemberFormError, type MemberField, type MemberFieldValue } from "../lib/member-fields";
import { CustomFieldInputs } from "./custom-field-inputs";

type Profile = {
  firstName: string; lastName: string; phone: string; email?: string | null; dateOfBirth?: string | null;
  gender?: string | null; heightCm?: number | null; weightKg?: number | null; emergencyName?: string | null;
  emergencyPhone?: string | null; homeBranchId: string; status: string; joinedAt: string; source?: string | null;
  address?: string | null; customFieldValues?: MemberFieldValue[];
};
const dateInput = (value?: string | null) => value ? new Date(value).toISOString().slice(0, 10) : "";

export function MemberForm({ member, branches, onClose, onSave }: {
  member?: Profile; branches: { id: string; name: string }[]; onClose: () => void; onSave: (data: FormData) => Promise<void>;
}) {
  const [fields, setFields] = useState<MemberField[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>(() => Object.fromEntries((member?.customFieldValues ?? []).map((item) => [item.fieldId, item.value])));
  const [touched, setTouched] = useState(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const errorBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await apiFetch("/member-fields");
        if (!response.ok) throw new Error(await responseMessage(response, "Could not load member form fields"));
        const data: MemberField[] = await response.json();
        if (!cancelled) setFields(data);
      } catch (reason) { if (!cancelled) { setError(reason instanceof Error ? reason.message : "Could not load form fields"); setLoadFailed(true); } }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const submittedAnswers = Object.fromEntries(fields.filter((field) => !member || touched.has(field.id)).map((field) => [field.id, answers[field.id] ?? (field.type === "CHECKBOX" ? false : null)]));
  return <div className="modal-backdrop" role="presentation" onMouseDown={() => { if (!busy) onClose(); }}>
    <div className="modal member-form-modal" role="dialog" aria-modal="true" aria-labelledby="member-form-title" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-title"><div><span className="eyebrow">{member ? "EDIT PROFILE" : "NEW PROFILE"}</span><h2 id="member-form-title">{member ? `${member.firstName} ${member.lastName}` : "Add member"}</h2></div><button disabled={busy} className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
      <form onSubmit={async (event) => {
        event.preventDefault(); if (busy || loading || loadFailed) return;
        const data = new FormData(event.currentTarget);
        setBusy(true); setError(""); setFieldErrors({});
        try { await onSave(data); }
        catch (reason) {
          setError(reason instanceof Error ? reason.message : "Could not save member. Please try again.");
          if (reason instanceof MemberFormError) setFieldErrors(reason.fieldErrors);
          window.setTimeout(() => errorBox.current?.focus(), 0);
        } finally { setBusy(false); }
      }}>
        <fieldset disabled={busy} className="member-form-fields full">
          <label>First name<input required maxLength={100} name="firstName" autoFocus defaultValue={member?.firstName} /></label>
          <label>Last name<input required maxLength={100} name="lastName" defaultValue={member?.lastName} /></label>
          <label>Phone<input required name="phone" type="tel" minLength={7} maxLength={20} placeholder="e.g. +91 98765 43210" defaultValue={member?.phone} /></label>
          <label>Email<input name="email" type="email" defaultValue={member?.email ?? ""} /></label>
          <label>Date of birth<input name="dateOfBirth" type="date" defaultValue={dateInput(member?.dateOfBirth)} /></label>
          <label>Gender<select name="gender" defaultValue={member?.gender ?? ""}><option value="">Not specified</option><option value="M">Male</option><option value="F">Female</option></select></label>
          <label>Height (cm)<input name="heightCm" type="number" min="80" max="250" step="1" defaultValue={member?.heightCm ?? ""} /></label>
          <label>Weight (kg)<input name="weightKg" type="number" min="20" max="400" step="0.1" defaultValue={member?.weightKg ?? ""} /></label>
          <label>Emergency contact<input name="emergencyName" defaultValue={member?.emergencyName ?? ""} /></label>
          <label>Emergency phone<input name="emergencyPhone" type="tel" minLength={7} maxLength={20} placeholder="e.g. +91 98765 43210" defaultValue={member?.emergencyPhone ?? ""} /></label>
          <label>Home branch<select required name="branchId" defaultValue={member?.homeBranchId ?? branches[0]?.id}>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
          <label>Status<select name="status" defaultValue={member?.status ?? "LEAD"}>{["LEAD", "TRIAL", "ACTIVE", "FROZEN", "EXPIRED", "CANCELLED"].map((value) => <option key={value} value={value}>{value.toLowerCase()}</option>)}</select></label>
          <label>Joined on<input name="joinedAt" type="date" defaultValue={dateInput(member?.joinedAt) || dateInput(new Date().toISOString())} /></label>
          <label>Source<input name="source" placeholder="Walk-in, referral, campaign..." defaultValue={member?.source ?? ""} /></label>
          <label className="full">Address<textarea name="address" rows={3} defaultValue={member?.address ?? ""} /></label>
          {loading ? <p className="full custom-form-help" role="status">Loading additional fields...</p> : fields.length > 0 && <><div className="full custom-form-heading"><h3>Additional information</h3><p>Your gym’s custom member details. * Required for new members.</p></div><CustomFieldInputs fields={fields} answers={answers} creating={!member} touched={touched} errors={fieldErrors} onChange={(id, value) => { setAnswers((current) => ({ ...current, [id]: value })); setTouched((current) => new Set(current).add(id)); }} /></>}
          <input type="hidden" name="customFields" value={JSON.stringify(submittedAnswers)} />
        </fieldset>
        {error && <div className="full custom-form-notice" ref={errorBox} tabIndex={-1} role="alert">{error}{loadFailed && <p>Close and reopen this form to retry.</p>}</div>}
        <div className="form-actions full"><button disabled={busy} type="button" className="secondary" onClick={onClose}>Cancel</button><button disabled={busy || loading || loadFailed} className="primary" type="submit"><Plus size={17} />{busy ? "Saving..." : member ? "Save changes" : "Add member"}</button></div>
      </form>
    </div>
  </div>;
}
