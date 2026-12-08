import { notFound } from "next/navigation";
import { publicOperator } from "../../lib/public-operator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Data deletion | Gym Growth OS" };
export default function DataDeletionPage() {
  const operator = publicOperator();
  if (!operator) notFound();
  return <main className="policy-page"><article className="policy-card">
    <a href="/" className="policy-brand">GYM GROWTH OS</a><span className="eyebrow">YOUR DATA</span><h1>Request data deletion</h1>
    <p>Gym Growth OS is operated by {operator.name}. You can request deletion by emailing <a href={`mailto:${operator.email}?subject=Gym%20Growth%20OS%20data%20deletion%20request`}>{operator.email}</a>.</p>
    <ol><li>Use the email associated with your account when possible.</li><li>Include your gym workspace name and identify the records or account involved.</li><li>Describe whether you want to delete an account, remove a connection, or request removal of member records. Do not include passwords, access tokens or verification codes.</li></ol>
    <p>We may ask for information to verify your identity and authority over the records. If you are a gym member, contact your gym first so it can identify the records it manages. Records needed for applicable obligations or necessary audit history may require separate handling.</p>
    <h2>WhatsApp access</h2><p>Gym Owners can disconnect the application in WhatsApp settings. This clears the connection credentials held by the application and cancels pending messages tied to that connection. Existing message and delivery history is not automatically deleted.</p>
    <p>To revoke the Meta authorization as well, remove Gym Growth OS from Meta Business Integrations. Removing that authorization does not itself delete records previously held by this application; send a deletion request for those records.</p>
    <footer><a href="/privacy">Privacy notice</a><a href="/">Return to sign in</a></footer>
  </article></main>;
}
