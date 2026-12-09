"use client";

import type { MemberField } from "../lib/member-fields";

export function CustomFieldInputs({ fields, answers, onChange, errors = {}, creating = true, touched = new Set<string>(), preview = false }: {
  fields: MemberField[]; answers: Record<string, unknown>; onChange: (id: string, value: unknown) => void;
  errors?: Record<string, string>; creating?: boolean; touched?: Set<string>; preview?: boolean;
}) {
  return <>{fields.map((field) => {
    const value = answers[field.id];
    const required = !preview && field.required && (creating || touched.has(field.id) || (value !== undefined && value !== null && value !== ""));
    const errorId = `custom-error-${field.id}`;
    const common = { id: `custom-${field.id}`, required, "aria-invalid": !!errors[field.id], "aria-describedby": errors[field.id] ? errorId : undefined };
    return <div key={field.id} className={`custom-member-field${field.type === "LONG_TEXT" ? " full" : ""}`}>
      <label htmlFor={common.id} className={field.type === "CHECKBOX" ? "custom-checkbox" : undefined}>
        {field.type === "CHECKBOX" && <input {...common} type="checkbox" checked={value === true} onChange={(event) => onChange(field.id, event.target.checked)} />}
        <span>{field.label}{field.required && <span className="custom-required"> *</span>}</span>
        {field.type === "TEXT" && <input {...common} maxLength={200} value={String(value ?? "")} onChange={(event) => onChange(field.id, event.target.value)} />}
        {field.type === "LONG_TEXT" && <textarea {...common} maxLength={2000} rows={3} value={String(value ?? "")} onChange={(event) => onChange(field.id, event.target.value)} />}
        {field.type === "NUMBER" && <input {...common} type="number" step="any" min={-1e12} max={1e12} value={String(value ?? "")} onChange={(event) => onChange(field.id, event.target.value === "" ? null : Number(event.target.value))} />}
        {field.type === "DATE" && <input {...common} type="date" min="0001-01-01" max="9999-12-31" value={String(value ?? "")} onChange={(event) => onChange(field.id, event.target.value)} />}
        {field.type === "DROPDOWN" && <select {...common} value={String(value ?? "")} onChange={(event) => onChange(field.id, event.target.value)}><option value="">Select an option</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select>}
      </label>
      {!creating && field.required && !required && <small>Required for new members. Existing records can be completed later.</small>}
      {errors[field.id] && <p className="custom-field-error" id={errorId} role="alert">{errors[field.id]}</p>}
    </div>;
  })}</>;
}
