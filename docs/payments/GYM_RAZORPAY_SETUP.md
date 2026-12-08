# Gym-owned Razorpay accounts

Implementation date: 2026-11-30. Local implementation is ready for code review;
Razorpay registration, authorization, payment and webhook acceptance are pending.

## Money flow

- Platform SaaS subscriptions use `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and
  `RAZORPAY_WEBHOOK_SECRET` on the platform account.
- New member payments use the invoice tenant's connected Razorpay OAuth account.
  Gateway fees and settlements follow that gym's merchant agreement.
- The platform does not collect, pool or pay out gym membership proceeds.
- Manual cash, bank-transfer and UPI payment recording remains available.

## Platform setup after registration

1. Register as a Razorpay Technology Partner and create an application in the
   Partner Dashboard. Use the development client for local/staging tests.
2. Configure the API environment using `.env.example`:
   - `RAZORPAY_OAUTH_MODE`: `test` locally/staging, `live` in production.
   - `RAZORPAY_OAUTH_CLIENT_ID` and `RAZORPAY_OAUTH_CLIENT_SECRET`: the selected
     development or production client credentials, kept on the server.
   - `RAZORPAY_OAUTH_REDIRECT_URI`: whitelist the exact callback in Razorpay.
     Local: `http://localhost:4000/v1/payment-settings/razorpay/callback`.
     Staging/production: the equivalent API URL over HTTPS.
   - `PAYMENT_CREDENTIALS_KEY`: a cryptographically random 32-byte key encoded
     as base64. Store it separately from database backups, retain it for restore,
     and never commit it. Changing it requires re-encryption or gym reconnection.
   - `RAZORPAY_OAUTH_WEBHOOK_SECRET`: a separate random secret for the partner
     application's gym-account webhooks.
   - `RAZORPAY_ALLOW_TEST_MODE=true` only in isolated staging if its Node
     environment is `production` but the selected Razorpay mode is `test`.
3. Set up the partner application's webhooks at the public API endpoint
   `/v1/payments/razorpay/gym-webhook` for `payment.captured`, `payment.failed`,
   and `account.app.authorization_revoked`. Confirm partner webhook availability
   and account attribution during registration. Use the gym OAuth webhook secret.
   The existing `/v1/payments/razorpay/webhook` is for platform collections only.
4. Configure automatic payment capture in the merchant account as appropriate.
   Authorized payments alone do not mark invoices paid.
5. Restart the API after changing its environment. Incomplete configuration
   shows Platform setup pending and disables Connect Razorpay.

No application secrets are entered by the gym Owner. Production and staging
must have separate credentials, encryption keys and webhook secrets. Do not
replace the platform's SaaS credentials with a gym's credentials.

## Owner walkthrough

1. Sign in as the gym Owner and choose **Payment settings**.
2. Select **Connect Razorpay**, authorize the account on Razorpay, and return
   to the gym workspace. The same Owner session must still be active.
3. Verify the merchant identifier and mode; select **Check connection**.
4. In Billing, open a payable invoice and select **Create payment link**.
5. Share the link. Member checkout uses the gym's public OAuth token, and
   server-side requests use that connection's encrypted access token.
6. Verify the callback, webhook, invoice balance and receipt with a test payment.
7. Repeat with a second gym/account and test that events cannot cross tenants.
8. Review disconnect, reconnect, authorization denial, token expiry and provider
   failure. Reconnecting/disconnecting stops outstanding links from accepting
   new payments; create replacement links for unpaid invoices.

Tokens are encrypted with tenant/connection/mode binding. OAuth state is
one-time, expires after ten minutes, and is bound to the initiating user,
session, tenant, client and environment. Tokens refresh when needed; a refresh
also occurs on use after 60 days, before the documented refresh-token expiry.
An unused connection can eventually require reauthorization. Revocations and
connection changes are audited without tokens. Platform Admin sees readiness
only; Owners manage the connection.

## Migration and existing payments

Migration `20261130120000_gym_razorpay_connections` adds connection/state tables
and binds new member links to a connection. Partial unique database indexes
prevent simultaneous active connections for one tenant/environment or one
merchant/environment across gyms.

Unpaid legacy member links created against the platform account are revoked by
the migration. Captured history and platform subscription links remain intact.
Pending/late legacy payments require explicit reconciliation against the old
account before staff record any confirmed receipt; never ask a member to pay
again solely because their old link is no longer available.

New gym callbacks verify the server-held order and OAuth client-secret HMAC,
then fetch captured payment status in the gym's merchant context. Webhooks
validate their raw-body signature and merchant/order/environment association.
Late captured events on original orders can still reconcile after disconnect;
events do not automatically move existing orders to a new connection. Invoice
balance conflicts/voids require support review and must not silently overpay
an invoice. Refund/dispute reconciliation remains a separate pre-production task.

## Direct UPI alternative

Direct UPI with manual staff confirmation is now implemented independently of
Razorpay. See [Direct UPI setup and walkthrough](DIRECT_UPI.md). Owner receiving
settings, invoice-bound links, WhatsApp sharing and member QR/app payment are
available locally. Staff must verify the bank credit and record the transaction;
mobile app and live WhatsApp acceptance remain pending.

## Provider references

- [Razorpay OAuth integration](https://razorpay.com/docs/partners/technology-partners/onboard-businesses/integrate-oauth/integration-steps)
- [Razorpay webhook validation](https://razorpay.com/docs/webhooks/validate-test)
- [NPCI BHIM overview and QR sharing](https://www.npci.org.in/product/bhim)
