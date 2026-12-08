# Direct UPI membership payments

Implemented locally on 2026-11-30. No Razorpay registration or credentials are
required for this option. Mobile app, WhatsApp and browser acceptance are pending.

## Owner setup

1. Open **Payment settings → Direct UPI** in the gym workspace.
2. Enter the gym's receiving UPI ID and payee/business name. Confirm the receiving
   address in the bank/UPI app; the application validates syntax, not ownership.
3. Enable direct UPI requests and acknowledge that the receiving account belongs
   to this gym, then save. Only the Owner can change these settings.
4. Check the receiving name in a real UPI app during the later payment walkthrough.
   Use an account approved by the bank/payment app for the gym's business use.

Changes are audited with the old/new details. Every save changes the configuration
revision, invalidating previous direct-UPI payment pages. Razorpay connections and
platform subscription billing are independent of these settings.

## Staff request and WhatsApp sharing

1. Open **Members → member profile → Membership payments**, or open the invoice
   under **Billing**. Staff need payment-write permission and branch access.
2. Select **Request UPI payment** on an invoice with an outstanding balance.
3. A unique request is generated for the current balance, with a seven-day expiry
   by default (API permits 1–30 days). The receiving UPI details and settings
   revision are snapshotted; the database stores a hash of the secret link token.
4. Choose **Share on WhatsApp** and send from the gym's WhatsApp account. It
   prepares a message to the member's Indian mobile number; staff must send it.
   For unsupported/missing phone formats, copy the message into the existing chat.
5. The message contains the invoice reference, amount, HTTPS payment-page link,
   and instructions to reply in that conversation with a screenshot and UTR.
6. The sharing QR in the staff dialog opens the payment page. That page displays
   a separate receiving QR encoding the UPI payment request.

This uses normal WhatsApp sharing. It does not claim to send an API message,
track delivery, import screenshots or add an inbox. Automated tenant WhatsApp
messages/reminders remain a separate integration.

## Member payment

The HTTPS page displays the gym, invoice reference, requested amount, payee and
UPI ID. **Pay using UPI app** opens the generic UPI intent where supported. The
amount and reference are prefilled. Otherwise members can scan/download the
payment QR or copy the UPI ID. Compatibility depends on browser, device, app and
the receiving account; verify Android/iOS and WhatsApp in-app browsers before
production. No UPI PIN or bank login is collected by Gym Growth OS.

The member replies with the screenshot and transaction reference in the gym's
original chat. The page remains awaiting staff confirmation until a ledger
payment is recorded. Refresh/focus/periodic checks only read invoice status;
opening a link, scanning a QR or returning from a payment app never records a
payment automatically.

Members need a publicly reachable HTTPS site/API for actual WhatsApp/mobile
testing. A localhost URL only works on the development computer, not their phone.

## Staff confirmation and receipts

1. Find the actual credit in the gym's bank or merchant account. A screenshot or
   the member's claim alone is insufficient.
2. Select **Record UPI payment** from the member's invoice or Billing.
3. Enter actual amount received, UTR/reference, payment date and optional note.
4. Acknowledge that the bank credit was verified, then confirm.
5. Existing billing logic generates a receipt, updates the invoice and records
   the staff actor, reference and bank-verification acknowledgement in the audit.
   Partial payment leaves the remaining balance due. Recording a payment does not
   independently renew or alter the membership access dates.

Manual UPI entries through the existing Billing form also require a transaction
reference and bank-credit acknowledgement. Canonical UPI references are unique
per gym; lower/upper case and whitespace do not create separate credits. Repeat
requests with the same idempotency key return the prior result after invoice
scope validation. Reversal retains the historical reference and audit but releases
its canonical reservation for an authorized correction/re-entry.

## Expiry and reconciliation

The payment page stops offering an intent/QR when the request expires, the gym
is inactive, direct UPI is disabled, the receiving settings change, the invoice
is voided, or its balance changes. Fully paid invoices show that staff recorded
payment. Staff must generate a fresh link for a remaining or changed balance.

Expiry disables the application page, not the UPI address itself. Someone with
an old downloaded receiving QR or copied UPI ID may still transfer funds.
Payment apps can allow amount changes. Always reconcile actual bank credits,
including late or unexpected payments, before requesting repeat payment.

## API endpoints

- Owner: `GET/PUT /v1/payment-settings/upi`.
- Staff: `POST /v1/invoices/:invoiceId/upi-requests`.
- Staff confirmation: `POST /v1/invoices/:invoiceId/upi-payment`.
- Public read only: `GET /v1/public/upi-requests/:token` (`Cache-Control: no-store`).

No public endpoint confirms payment. Confirmation routes require authenticated
payment-write permission; invoice operations enforce tenant and branch scope.
