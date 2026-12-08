# WhatsApp Cloud API: isolated demo test

This increment connects the existing `gymgrowthos-pilot-demo` tenant to Meta's
test sender. An authorized operator can send `hello_world` or an approved
reminder sample from **Send WhatsApp test**. Automatic reminders and the existing
**Test send** dialog use simulation by default; real scheduled demo reminders
have a separate opt-in described below. No migration or demo fixture refresh
is needed. No credentials are returned to the browser.

## 1. Configure the local API

Open the root `.env` in your editor and add these values. Obtain the version,
temporary access token, Phone Number ID and WhatsApp Business Account ID from
Meta App Dashboard > WhatsApp > API Setup. Copy the IDs, not the displayed phone
number. Use the same recipient you verified for the successful dashboard test.

```dotenv
WHATSAPP_PILOT_ENABLED=true
WHATSAPP_GRAPH_API_VERSION=vXX.0
WHATSAPP_ACCESS_TOKEN=your-temporary-access-token
WHATSAPP_PHONE_NUMBER_ID=your-test-phone-number-id
WHATSAPP_BUSINESS_ACCOUNT_ID=your-test-whatsapp-business-account-id
WHATSAPP_TEST_RECIPIENTS=91XXXXXXXXXX
WHATSAPP_APP_SECRET=your-meta-app-secret
WHATSAPP_WEBHOOK_VERIFY_TOKEN=your-own-long-random-verification-string
```

Replace `vXX.0` with the version shown in Meta's generated request. The App
Secret is under App settings > Basic. The verification token is a new secret
you choose yourself; it is different from the access token and App Secret.
Keep all secrets in `.env`, which is ignored by Git. Do not paste them into chat.

Recipients must include country code, digits only, and already be approved in
Meta API Setup. For several approved recipients, separate their numbers with
commas. An optional leading `+` is accepted by the app. Demo fixture phone
numbers are synthetic and are never selected for a real send.

Restart `pnpm dev` from the repository root after changing these settings.
Turbo forwards the WhatsApp environment variables to the API. No changes to
`NEXT_PUBLIC_API_URL` are needed for the first local send.

## 2. Send from the application

1. Sign in as the demo Owner, workspace `gymgrowthos-pilot-demo`.
2. Open Notifications and find **Send a real WhatsApp test**.
3. Enter the same allowed recipient with country code and click
   **Send WhatsApp test** once. This sends a real message.
4. Check the recipient's WhatsApp. In history, the message preview is
   `Meta hello_world test template (en_US)`; Meta supplies its actual content.
5. `Sent` means Meta accepted the request, not proof of delivery. Without
   webhooks it stays Sent even if the phone receives the message.

The application rejects other tenants, unlisted recipients, missing settings,
and sender changes. Each pilot event has one attempt. No automatic retries are
made because a network timeout may occur after Meta accepted the message. Check
the recipient and history before deliberately creating another test.

## 3. Connect delivery webhooks

Outbound test sending works on localhost. Meta's callbacks require a publicly
reachable HTTPS URL forwarding to the local API on port 4000, or an HTTPS API
deployment. Keep the tunnel running during the test. Exposing the API also
exposes its other public routes; use your isolated local demo environment.

For this local test, use `outputs/whatsapp-webhook-proxy.cjs` to forward only
GET/POST `/v1/webhooks/whatsapp` through port 4001. Start it with
`pnpm exec dotenv -e .env -- node outputs/whatsapp-webhook-proxy.cjs`, then point
the HTTPS tunnel to `http://127.0.0.1:4001`. Other paths return 404. Cloudflare
Quick Tunnel URLs are temporary and change when the tunnel is recreated; update
the callback in Meta after restarting the tunnel. The application, proxy and
tunnel must all remain running.

In Meta's WhatsApp Configuration / Webhooks section:

1. Set Callback URL to `https://YOUR-API-HOST/v1/webhooks/whatsapp`.
2. Set Verify token to the exact `WHATSAPP_WEBHOOK_VERIFY_TOKEN` from `.env`.
3. Click Verify and save.
4. Subscribe to the **messages** webhook field for the WhatsApp Business Account.
   Ensure this app is subscribed to that account. If dashboard setup does not do
   this, Meta's API is `POST /<WABA-ID>/subscribed_apps` with an authorized token.
5. Send another test from the app. Refresh Notifications after receiving it.
   A signed `delivered` or `read` callback changes the event to Delivered. Read
   callbacks count as delivery; read status is not separately stored.

GET verification echoes `hub.challenge` only for a matching token. POST events
require a valid `X-Hub-Signature-256` using the raw body and App Secret. Delivery
updates match the WABA, sender Phone Number ID, demo tenant, recipient and Meta
message ID. Duplicate or late failure callbacks cannot downgrade Delivered.
Inbound messages are acknowledged but no inbox or automatic replies are added.

## Troubleshooting

- Button disabled: check all send settings, the exact version format and allowed
  recipients; restart the API. The pilot exists only in the isolated demo tenant.
- Meta error 190: renew the temporary token in API Setup and restart the API.
- Recipient error: use the recipient verified in Meta, with the country code;
  also add it to `WHATSAPP_TEST_RECIPIENTS`.
- Message received but history stays Sent: verify public HTTPS reachability,
  messages subscription, WABA app subscription and the matching App Secret.
  A verified callback and a subscribed messages field are not sufficient if the
  WABA is subscribed to a different app. Confirm the app that issued the sending
  token is listed under `GET /<WABA-ID>/subscribed_apps`; subscribe that app with
  its authorized token if missing. This mismatch was found and corrected in the
  local walkthrough on 2026-12-07. Test a fresh message afterward.
- No message after a network error: check WhatsApp and history before resending.
- Changing the test sender invalidates queued pilot events; create a fresh test.

## Reminder templates (added 7 December 2026)

Two templates were submitted to the current WABA for Meta review as Utility,
English (US), with positional body parameters and synthetic examples:

| App reminder | Meta template | Parameter order |
| --- | --- | --- |
| Membership renewal | `gymos_membership_expiry_v1` | member first name, plan, gym, expiry date |
| Payment due | `gymos_payment_due_v1` | member first name, invoice number, gym, outstanding amount, invoice due date |

Membership body: `Hi {{1}}, your {{2}} membership at {{3}} expires on {{4}}. This is a reminder about your current membership.`

Payment body: `Hi {{1}}, your outstanding balance for invoice {{2}} at {{3}} is {{4}}, due on {{5}}. Please contact the gym if you have already paid.`

Open Notifications and click Refresh status to retrieve Meta's current review
status. Select Membership expiry or Payment reminder under **WhatsApp template**
once approved, then send a test to the allowed recipient. Tests use synthetic
sample details; the preview/history records the corresponding message text.
The backend checks approval and exact body content again before each send.
Pending, rejected, paused, unavailable or changed templates cannot be sent.
Editing the local simulated template body does not edit the Meta template.

Real automatic reminders are OFF by default. After both reminder test sends
reach Delivered, the operator can opt in for the isolated demo with
`WHATSAPP_DEMO_REMINDERS_ENABLED=true` in `.env` and restart the API. A demo
member must have an explicitly allowed test recipient number and a matching
expiry/invoice due date for the enabled reminder policy. Indian 10-digit member
numbers are normalized with country code 91 for comparison. Other tenants and
nonallowlisted recipients continue to use simulated delivery. Do not replace
the synthetic fixtures with real customer data. Use only operator-controlled
numbers for this walkthrough.

The existing reminder schedule and per-day idempotency keys apply; a previously
simulated event with the same key is not resent automatically when live mode is
enabled. Choose a fresh test record/date if needed. Scheduled live reminders
snapshot their parameters, sender and message preview; each has one attempt,
and delivery webhooks update the same notification ledger. A timeout never
causes an automatic duplicate send. Template approval is checked at delivery,
including when a queued template has since been paused or changed.

This remains a controlled demo. Tenant-owned production credentials, recipient
consent management, production retry/rate-limit controls and durable hosting
are still separate work. The test sender and temporary tunnel remain in use.

References:
- [Meta Cloud API setup](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started)
- [Meta API collection, tokens and account subscriptions](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api)
- [Webhook verification and signatures](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)
