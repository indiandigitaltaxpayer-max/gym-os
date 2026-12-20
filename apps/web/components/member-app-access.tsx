"use client";

import { useState } from "react";
import { Copy, Smartphone } from "lucide-react";
import { apiFetch, responseMessage } from "../lib/api";

type Invitation = { workspace: string; memberNumber: string; activationCode: string; expiresAt: string };

export function MemberAppAccess({ memberId }: { memberId: string }) {
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function issueInvitation() {
    setBusy(true);
    setMessage("");
    try {
      const response = await apiFetch(`/members/${encodeURIComponent(memberId)}/app-invitation`, { method: "POST" });
      if (!response.ok) {
        setMessage(await responseMessage(response, "Could not create the app code"));
        return;
      }
      setInvitation(await response.json());
    } catch {
      setMessage("Could not reach Gym Growth OS. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitation(value: Invitation) {
    try {
      await navigator.clipboard.writeText(`Gym Growth OS\nGym workspace: ${value.workspace}\nMember number: ${value.memberNumber}\nActivation code: ${value.activationCode}`);
      setMessage("App invitation copied");
    } catch {
      setMessage("Select and copy the activation code below.");
    }
  }

  return <section className="profile-section member-app-access">
    <h3>Member app access</h3>
    <p>Verify the member’s identity before sharing this one-time code for activation or password reset.</p>
    <button className="secondary" disabled={busy} onClick={() => void issueInvitation()}>
      <Smartphone size={16} /> {busy ? "Creating code…" : invitation ? "Replace app code" : "Create app code"}
    </button>
    {invitation && <div className="member-app-invitation">
      <p>Workspace <strong>{invitation.workspace}</strong> · Member <strong>{invitation.memberNumber}</strong></p>
      <label>Activation code<input readOnly value={invitation.activationCode} onFocus={(event) => event.target.select()} /></label>
      <p>Expires at {new Date(invitation.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.</p>
      <button className="secondary" onClick={() => void copyInvitation(invitation)}><Copy size={16} /> Copy invitation</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}
