type WorkspaceAccess = {
  roles: string[];
  permissions: string[];
};

export const workspaceViews = {
  work: { label: "Work" },
  overview: { label: "Overview" },
  members: { label: "Members", permissions: ["member.read"] },
  memberships: { label: "Memberships", permissions: ["member.read"] },
  billing: { label: "Billing", permissions: ["payment.read", "payment.write"] },
  attendance: { label: "Attendance", permissions: ["attendance.read"] },
  leads: { label: "Leads", permissions: ["lead.read"] },
  notifications: { label: "Notifications", permissions: ["notification.read"] },
  reports: { label: "Reports", permissions: ["report.operations.read", "report.finance.read"] },
  finance: { label: "Finance", permissions: ["finance.read"] },
  staff: { label: "Staff", permissions: ["staff.manage", "staff.manage.limited"] },
  imports: { label: "Import data", ownerOnly: true },
  "member-fields": { label: "Member form", ownerOnly: true },
  branding: { label: "Gym branding", ownerOnly: true },
  subscription: { label: "Subscription", ownerOnly: true },
  "payment-settings": { label: "Payment settings", ownerOnly: true },
  "whatsapp-settings": { label: "WhatsApp settings", ownerOnly: true },
} satisfies Record<string, { label: string; permissions?: string[]; ownerOnly?: boolean }>;

export type WorkspaceView = keyof typeof workspaceViews;
export const workspaceViewKeys = Object.keys(workspaceViews) as WorkspaceView[];

export function readWorkspaceView(value: string | null): WorkspaceView {
  return value && Object.hasOwn(workspaceViews, value) ? value as WorkspaceView : "overview";
}

export function canOpenWorkspaceView(view: WorkspaceView, user: WorkspaceAccess): boolean {
  const entry = workspaceViews[view];
  if ("ownerOnly" in entry) return user.roles.includes("Owner");
  return !("permissions" in entry) || entry.permissions.some((permission) => user.permissions.includes(permission));
}
