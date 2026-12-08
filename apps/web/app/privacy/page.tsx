import { notFound } from "next/navigation";
import { publicOperator } from "../../lib/public-operator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy | Gym Growth OS" };
export default function PrivacyPage() {
  const operator = publicOperator();
  if (!operator) notFound();
  return <main className="policy-page"><article className="policy-card">
    <a href="/" className="policy-brand">GYM GROWTH OS</a>
    <span className="eyebrow">PRIVACY NOTICE · UPDATED 8 DECEMBER 2026</span>
    <h1>Privacy notice</h1>
    <p>Gym Growth OS is operated by {operator.name}. Contact us at <a href={`mailto:${operator.email}`}>{operator.email}</a>{operator.website && <> or visit <a href={operator.website}>our website</a></>}.</p>
    <p>This staging application is for demonstrations and integration review. Use synthetic member, payment and attendance records here. It is not intended for a gym's live customer operations.</p>
    <h2>Information processed by the application</h2>
    <p>Gym staff may enter member and lead names, contact details, membership details, attendance, invoice and payment records, notes and staff account information. Authentication uses account details, session records and technical information such as IP addresses and browser information.</p>
    <p>When a gym authorizes a WhatsApp connection, the application processes its account and sender identifiers, business name, authorization credentials, template information, outbound notification content, recipient details and delivery events. The current release does not provide a stored WhatsApp inbox.</p>
    <h2>How information is used</h2>
    <p>Information supports the gym workspace, account access, membership and payment administration, attendance, reporting, requested communications, troubleshooting and audit history. Gym staff are responsible for entering appropriate information and obtaining the permissions needed to contact members.</p>
    <h2>Service providers and disclosure</h2>
    <p>The staging application and its database are hosted on Render. If WhatsApp features are enabled, relevant recipient details, template parameters and message content are transmitted to Meta's WhatsApp Business Platform. If payment features are enabled, the payment provider processes information needed for that transaction. These providers process information under their own terms and policies.</p>
    <p>Account data is made available to authorized staff within the relevant gym and to platform administrators for operating and supporting the service. We may disclose information when required by applicable law.</p>
    <h2>Storage, access and retention</h2>
    <p>Access is controlled through authenticated accounts, gym boundaries and staff roles. WhatsApp authorization credentials are encrypted in application storage. Keep passwords, verification codes and API secrets out of member notes and support requests.</p>
    <p>Records may be retained while required to operate the workspace, resolve support requests or maintain necessary audit and transaction history. Staging records may be reset or removed during testing and are not a permanent archive.</p>
    <h2>Your requests and choices</h2>
    <p>For access, correction or deletion requests, contact <a href={`mailto:${operator.email}`}>{operator.email}</a>. Gym members should identify the gym involved; we may need to verify the requester and the gym's authority before acting. Some records may need to be retained for applicable obligations or legitimate audit requirements.</p>
    <p>A gym Owner can disconnect an application WhatsApp connection in WhatsApp settings. The Owner can separately remove the application's authorization in Meta Business Integrations. Members can ask their gym to stop WhatsApp messages.</p>
    <p>See <a href="/data-deletion">data deletion instructions</a> for how to make a request. Updates to this notice will appear on this page.</p>
    <footer><a href="/">Return to sign in</a><a href="/data-deletion">Data deletion</a></footer>
  </article></main>;
}
