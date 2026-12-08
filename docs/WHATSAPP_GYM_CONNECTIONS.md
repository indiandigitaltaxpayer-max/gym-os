# Gym-owned WhatsApp connections

Implemented on 7 December 2026. This is the connection foundation and Owner
settings workflow. The existing environment-based connection remains an
isolated demo feature, not a default sender for customer gyms.

## Owner and Platform Admin workflow

Owners open **WhatsApp settings** in the sidebar, or `/?view=whatsapp-settings`.
Only an Owner can start signup, finish number setup, check or disconnect the
gym's connection. Managers with notification permissions cannot manage it.
Platform Admin sees read-only WhatsApp readiness in each gym's detail view.
Neither response includes stored tokens or ciphertext.

Once the platform is ready, the Owner selects Connect WhatsApp, then Continue
with Meta. The latter opens Meta's Embedded Signup from a direct user click.
The current implementation targets the default Cloud API flow in Embedded
Signup v4. Its configuration selects the Cloud API product; deprecated v2/v3
session settings are not used. Coexistence, WABA-only and grant-only finish
events require assisted setup and are not automatically accepted here.

The frontend combines the short-lived authorization code with the selected
account/phone IDs. The API exchanges the code, confirms the token's app and
validity, and verifies that the phone belongs to the authorized account.
The connection is initially Authorized. The Owner then submits the number's
six-digit two-step PIN to subscribe the account and register the phone with
Meta. PINs are never saved. Connected means those connection steps succeeded;
it does not establish billing readiness or activate automatic member messages.

Check connection validates account/phone access with Meta. Expired or revoked
authorization requires reconnection. Disconnect clears local token storage,
cancels pending events tied to that connection, and invalidates pending signup
sessions. Delivery history is retained. This disconnect is local to Gym Growth
OS; to revoke the underlying grant too, the Owner removes the app in Meta
Business Integrations. It does not delete their WhatsApp account or number.

## Platform prerequisites

Set these server-side, in addition to the existing Graph version, App Secret
and webhook verify token:

```dotenv
WHATSAPP_CUSTOMER_ONBOARDING_ENABLED=false
WHATSAPP_APP_ID=
WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID=
WHATSAPP_PLATFORM_WEBHOOK_URL=https://YOUR-API/v1/webhooks/whatsapp
WHATSAPP_CREDENTIALS_KEY=
WEB_ORIGIN=https://YOUR-APP
```

Generate a canonical base64 random 32-byte encryption key and keep it separate
from database backups. The local development key was initialized in the
ignored root `.env`; it was not displayed or committed. Do not rotate this
value without migrating existing encrypted tokens.

Configure a current Facebook Login for Business Embedded Signup configuration
for the Cloud API product. Add the HTTPS application domain to Meta's allowed
domains and redirect URIs, enable the appropriate Login for Business/SDK
settings, and configure the public HTTPS webhook. Subscribe the app's WhatsApp
webhook to messages and account_update. Each customer WABA also needs an app
subscription; number activation performs that subscription automatically.

Complete applicable Tech Provider verification, business verification and
Advanced Access/App Review for WhatsApp management/messaging. Only enable
WHATSAPP_CUSTOMER_ONBOARDING_ENABLED after these are ready. The readiness check
validates local configuration, not Meta approval. Public customer signup needs
an actual approved Meta walkthrough before release.

Local HTTP hosting leaves Connect disabled. The temporary demo webhook tunnel
alone does not provide HTTPS hosting for the Owner's signup page. Existing
demo test sends remain under Notifications and do not appear as a tenant-owned
connection in this settings page.

## Storage and isolation

Migration `20261207120000_gym_whatsapp_connections` adds connection history,
hashed one-time signup states, a tenant connection revision and an optional
connection foreign key on notification events. Apply it with `pnpm db:deploy`
and regenerate the database client with `pnpm db:generate`.

Tokens use AES-256-GCM with tenant, connection, Meta app and phone ID as
authenticated binding data. Transplanting ciphertext to another binding fails
authentication. There is no customer credential fallback to demo environment
tokens. Partial unique indexes enforce one active connection per gym and
prevent active WABA/sender sharing across gyms.

Signup state is hashed, expires after ten minutes, and is bound to the Owner,
gym, login session, app and signup configuration. It can be consumed once.
Tenant revision checks prevent an in-flight signup completing after a
disconnect or replacement. Connection replacement erases old credentials and
cancels their pending events. Mutating settings routes require the configured
application Origin as well as authentication and an Owner role.

After signature verification, delivery routing resolves stored WABA/sender
ownership. Updates match that gym, connection ID, recipient and Meta message
ID. Unknown, disconnected or different-app senders cannot update gym events.
Legacy demo events remain restricted to the fixed demo account and null
connection ID. Connected-account delivery events are supported independently
of the demo flag.

## Verification and remaining release work

Unit checks cover Owner access, encryption binding, one-time state, stale
signup rejection, Origin checks, account/sender validation and safe responses.
The database-only isolation smoke script runs synthetic callback routing and
partial-uniqueness checks inside fully rolled-back transactions. No real
message is sent by it.

Still required before customer messaging: a live approved Embedded Signup
walkthrough, Meta billing setup, each gym's approved templates, consent and
opt-out management, actual tenant-specific send/scheduler integration,
production retry/rate-limit handling, lifecycle revocation handling and durable
hosting. Existing demo reminder-template review is independent of this work.
The generic credentials accessor and event connection binding are foundations
for that next messaging increment; customer reminders are not activated here.

Official references:
- [Embedded Signup implementation](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation)
- [Embedded Signup v4 configuration](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/version-4)
- [Tech Provider customer onboarding](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider)
