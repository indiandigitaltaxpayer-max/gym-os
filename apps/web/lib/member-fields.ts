export type MemberFieldType = "TEXT" | "LONG_TEXT" | "NUMBER" | "DATE" | "DROPDOWN" | "CHECKBOX";
export type MemberField = { id: string; label: string; type: MemberFieldType; required: boolean; options: string[]; position: number; archivedAt: string | null; _count?: { values: number } };
export type MemberFieldValue = { fieldId: string; value: string | number | boolean; field: Pick<MemberField, "id" | "label" | "type" | "position" | "archivedAt"> };
export const fieldTypes: { value: MemberFieldType; label: string }[] = [
  { value: "TEXT", label: "Short text" }, { value: "LONG_TEXT", label: "Long text" },
  { value: "NUMBER", label: "Number" }, { value: "DATE", label: "Date" },
  { value: "DROPDOWN", label: "Dropdown" }, { value: "CHECKBOX", label: "Checkbox" },
];

export function memberFormPayload(data: FormData) {
  const values = Object.fromEntries(data);
  return { ...values, customFields: JSON.parse(String(values.customFields ?? "{}")) as Record<string, unknown> };
}

export class MemberFormError extends Error {
  constructor(message: string, public fieldErrors: Record<string, string> = {}) { super(message); }
}

export async function memberSaveError(response: Response): Promise<MemberFormError> {
  try {
    const body = await response.json();
    return new MemberFormError(Array.isArray(body.message) ? body.message.join(". ") : body.message ?? "Could not save member", body.fieldErrors ?? {});
  } catch { return new MemberFormError("Could not save member. Please try again."); }
}
