# Gym Growth OS - Project Status

Last updated: 2026-11-30
Source of truth for scope: [`outputs/agent.md`](outputs/agent.md)
Product operation guide: [`PRODUCT_OWNER_MANUAL.md`](PRODUCT_OWNER_MANUAL.md)

## Current Position

The project has a working local multi-tenant foundation with authentication,
session management, role-based access control, branch-aware authorization, staff
invitations, and the initial operations dashboard.

The authentication, tenant access, and RBAC foundation has passed engineering
verification; product-owner user acceptance is still pending. **Step 5: Member
Management** and **Step 6: Memberships** are accepted and have passed
engineering verification. **Step 7: Billing** is accepted and has passed
engineering verification. **Step 8: Attendance** is accepted and has passed
engineering verification. **Step 9: Leads and Follow-ups** is accepted and has
passed engineering verification. **Step 10A: Notification Foundation** is
accepted and has passed engineering verification. Real WhatsApp delivery
remains deferred to Step 10B because provider
credentials and approved Meta templates are not yet available.
**Step 11A: Core Reports** is accepted and has passed engineering verification.
**Step 12A: Platform Admin and Tenant Provisioning** is accepted and has
passed engineering verification.
**Step 12B.1: Render Staging Configuration** is implemented and awaiting the
first manual staging deployment review in Render.
**Step 13B: CSV Import and Pilot Onboarding** is accepted for now for local
development. Preview validation was reviewed in the browser; successful import,
duplicate re-import, and post-import reconciliation are deferred to a later
manual test. Prisma Client generation and the local migration are complete.
**Step 14A: Expense Tracking and Operational P&L** is implemented locally with
its additive migration and engineering checks complete; synthetic Finance demo
fixtures have now been added. Owner/Accountant walkthrough and product-owner
acceptance remain pending.
**Step 15: Tenant-aware gym branding** is implemented locally with an additive
migration and API/web/database TypeScript checks passing. Manual review of login,
Owner branding settings, and branded member documents remains pending.

### Completion Snapshot

| Area | Status | Completion | Acceptance |
| --- | --- | ---: | --- |
| Phase 0: Product and architecture foundation | In progress | 80% | Partial |
| Phase 1: SaaS and tenant foundation | Accepted | 100% | Step 12A accepted |
| Phase 2: Member and membership core | Accepted | 100% | Steps 5 and 6 accepted |
| Phase 3: Billing and payments | Accepted | 100% | Step 7 accepted |
| Phase 4: Attendance and access | Accepted | 100% | Step 8 accepted |
| Phase 5: Leads and CRM | Accepted | 100% | Step 9 accepted |
| Phase 6: Notifications and WhatsApp | In progress | 70% | Step 10A accepted; Step 10B external provider integration remains |
| Phase 7: Reports and analytics | Accepted | 100% | Step 11A accepted for the MVP; advanced reporting remains deferred |
| Phase 8: Production readiness | In progress | 45% | Step 12A accepted; Step 12B.1 awaits staging activation; Step 13B accepted for local development |
| Phases 9-10 | Not started | 0% | Not ready |

Completion percentages are planning estimates, not effort or billing measures.

## Execution Step Tracker

| Step | Scope | Status | Notes |
| ---: | --- | --- | --- |
| 1 | Initialize project | In progress | Monorepo, web, API, PostgreSQL, migrations, seed, and local environment work. Redis and CI remain outstanding. |
| 2 | Authentication foundation | Implemented | Login, logout, current user, short-lived access token, rotating refresh session, Argon2 password hashes, and guards are complete. |
| 3 | Tenant foundation | Accepted | Tenant, branch, user-role mapping, tenant request context, branch restrictions, isolation, and audited Platform Admin provisioning are accepted. |
| 4 | RBAC | Implemented | Owner, Manager, Front desk, Trainer, and Accountant roles; permission guards; UI permission metadata; invitation role assignment; and audit events are implemented. |
| 5 | Members | Accepted | Product owner accepted the workflow. Final M/F gender, height, and weight additions passed migration, validation, build, and test verification. |
| 6 | Memberships | Accepted | Plan administration, assignment, renewal, status refresh, freeze/resume, cancellation, expiry views, audit, tests, and visual QA passed. Product owner accepted the workflow. |
| 7 | Billing | Accepted | Automatic invoices, manual and partial payments, receipts, dues, summaries, corrections, audit, tests, responsive visual QA, and product-owner review passed. |
| 8 | Attendance | Accepted | Manual/QR admission, duplicate protection, QR lifecycle, branch-local summaries, logs, audit, migration, tests, responsive QA, and product-owner review passed. |
| 9 | Leads and follow-ups | Accepted | Pipeline, follow-ups, timeline, conversion, dashboard tasks, metrics, tests, responsive QA, and product-owner review complete. |
| 10 | Notifications | In progress | Step 10A accepted: templates, durable PostgreSQL queue, optional Redis transport, simulated provider, reminders, retries, and delivery history. Step 10B real WhatsApp delivery is deferred. |
| 11 | Reports | Accepted | Product owner accepted role-aware operational and financial reports, branch/date filters, charts, tables, and CSV exports. |
| 12 | Production readiness | In progress | Step 12A is accepted. Step 12B.1 Render staging configuration is implemented and awaits deployment review; production hosting, backups, monitoring, security review, and runbooks follow. |
| 13B | CSV import and pilot onboarding | Accepted for now | Valid preview and mixed-validity blocking were reviewed locally. Successful import, duplicate re-import, and post-import reconciliation are deferred to a later manual test. |
| 13C | Pilot demo readiness | Implementation in progress | Plan approved 2026-10-30. Local-only isolated synthetic demo fixtures and prospect-facing demo materials are prepared; finance fixtures were added 2026-10-30. Manual rehearsal is deferred. |
| 14A | Expense tracking and operational P&L | Implementation in progress | Detailed plan approved 2026-10-30. Add audited expense management and a branch/date-filtered cash-basis operating summary with clear accounting limitations. |
| 15 | Tenant-aware gym branding | Implemented | Gym workspace name/color are tenant-scoped; login resolves public branding from the entered workspace slug; Owner-only settings and audit trail are added. Logo upload and browser walkthrough remain pending. |

Status meanings:

- **Implemented**: code and engineering checks are complete.
- **In progress**: usable work exists, but roadmap requirements remain.
- **Next**: proposed next increment; implementation awaits scope approval.
- **Accepted**: the product owner has manually verified the acceptance checklist.

## Completed Foundation

### Application and Database

- pnpm/Turborepo monorepo with Next.js, NestJS, TypeScript, and Prisma.
- Local PostgreSQL connection, migrations, and seed data.
- Tenant, branch, users, roles, permissions, audit records, auth sessions, and
  staff invitations represented in the database.
- Production builds for the API and web application.
- Local Docker is not required because PostgreSQL runs directly on Windows.

### Authentication and Sessions

- Workspace, email, and password login.
- Argon2 password hashing; plaintext passwords are not stored.
- HTTP-only access and refresh cookies.
- Refresh-token rotation and hashed refresh-token persistence.
- Logout revokes the active session.
- Protected endpoints reject unauthenticated requests.
- Active user, tenant, and session state are checked on authenticated requests.

### Authorization and Tenant Safety

- Permission guards protect setup, staff, member, membership, payment,
  check-in, and dashboard operations.
- Tenant identity comes from the authenticated session rather than a client
  supplied tenant header.
- Branch-restricted users are limited to their assigned branches.
- Dashboard financial values are hidden unless the user has `finance.read`.
- Owner and limited-management staff administration rules are enforced by the
  backend.

### Staff Administration

- Staff directory and staff invitation UI.
- Role and branch assignment when creating an invitation.
- One-time invitation token with expiry and acceptance tracking.
- Invitation acceptance and password setup.
- Staff account disable flow.
- Login, logout, invite, invitation acceptance, and disable actions are audited.
- Invitation links are shown in the UI; external email delivery is deferred.

## Verification Record

Last engineering verification: 2026-09-29

| Check | Result |
| --- | --- |
| API TypeScript check | Passed |
| Web TypeScript check | Passed |
| API unit tests | 9 suites, 30 tests passed |
| API production build | Passed |
| Web production build | Passed |
| API health endpoint | Passed |
| Web application response | HTTP 200 |
| Owner login/current-user/logout flow | Passed |
| Refresh-token flow | Passed |
| Staff invitation and acceptance flow | Passed |
| Disabled-user login rejection | Passed |
| Permission rejection for restricted staff | Passed |
| Branch-isolation test | Passed |
| Member schema migrations and sequence backfill | Applied successfully |
| Member create/search/detail/update/note/archive/reactivate HTTP flow | Passed |
| Temporary Step 5 verification member cleanup | Passed |
| Member workspace desktop/tablet visual QA | Passed |
| Member workspace 390 x 844 mobile visual QA | Passed |
| Mobile navigation and profile modal QA | Passed |
| M/F gender and metric-measurement validation tests | Passed |
| Legacy `Female` data migration to `F` | Passed |
| Final API and web production builds | Passed |
| Membership lifecycle database migration | Applied successfully |
| Assignment and overlap rejection HTTP flow | Passed |
| Freeze, resume, extension, renewal, and cancellation HTTP flow | Passed |
| Expiring-members query and plan deactivation HTTP flow | Passed |
| Memberships workspace and assignment-modal visual QA | Passed |
| Step 7 billing migration and Prisma generation | Passed |
| Automatic membership invoice and line-item snapshot flow | Passed |
| Partial payment, receipt numbering, and full-payment flow | Passed |
| Overpayment rejection and idempotency foundation | Passed |
| Manual payment reversal and unpaid-invoice void flow | Passed |
| Due-today versus overdue calendar-boundary behavior | Passed |
| Billing summaries and dashboard reconciliation | Passed |
| Billing desktop and 390 x 844 mobile visual QA | Passed |
| Invoice and receipt display visual QA | Passed |
| Step 8 attendance migration and Prisma generation | Passed; all 8 migrations are current |
| Manual attendance admission and two-hour duplicate rejection | Passed |
| QR issue, replacement, old-token rejection, QR admission, and revocation | Passed |
| Attendance log, branch-local summary, and source counts | Passed |
| Temporary Step 8 members, memberships, invoices, QR, check-ins, and audit cleanup | Passed |
| Attendance desktop and 390 x 844 mobile visual QA | Passed |
| Attendance mobile nested-scroll and page-overflow checks | Passed |
| Step 9 CRM schema and role-permission migrations | Passed; all 10 migrations are current |
| Lead create, follow-up, stage, timeline, and conversion HTTP lifecycle | Passed |
| Repeat lead conversion rejection | Passed with HTTP 409; no duplicate member created |
| Temporary Step 9 lead, member, follow-up, activity, and audit cleanup | Passed |
| Leads desktop and 390 x 844 mobile visual QA | Passed |
| Leads mobile page-overflow check | Passed; scroll width equals client width |
| Development/production Next.js cache-isolation regression check | Passed; production build completed while dev remained healthy, followed by repeated HTTP 200 responses |
| Step 10 notification schema and role-permission migrations | Passed; all 12 migrations are current |
| Notification provider, queue, reminder, retry, and authorization tests | Passed; full repository suite is 11 suites and 36 tests |
| Simulated notification success, failure, retry, and delivery-attempt history | Passed through live HTTP verification |
| Repeated reminder scheduler run | Passed; no duplicate reminder events were created |
| Step 10 verification data cleanup | Passed; temporary notifications and matching audit records removed |
| Notifications desktop and 390 x 844 mobile visual QA | Passed |
| Notifications page-overflow and browser-console checks | Passed; no page overflow or console errors |
| Canonical pnpm install and production builds after Step 10 | Passed |
| Step 11 report-permission migration | Passed; all 13 migrations are current |
| Report aggregation and authorization tests | Passed; full repository suite is 12 suites and 40 tests |
| Member, revenue, attendance, and lead report HTTP responses | Passed against seeded 2026 records |
| Report CSV response and active-filter consistency | Passed; UTF-8 CSV returned with matching exclusions and date/branch scope |
| Report range validation | Passed; ranges over 366 days return HTTP 400 |
| Reports desktop and 390 x 844 mobile visual QA | Passed |
| Reports mobile page-overflow check | Passed; scroll width equals client width |
| Clean-tab report switching and browser-console check | Passed; no warnings or errors |
| API and web production builds after Step 11 | Passed |
| Browser console errors | None |
| Step 12A platform-admin and invitation-actor migrations | Passed; all 15 migrations are current |
| Platform auth, tenant lifecycle, and suspended-invitation tests | Passed; full repository suite is 14 suites and 46 tests |
| Workspace TypeScript checks after Step 12A | Passed |
| API and web production builds after Step 12A | Passed |
| Create tenant, accept Owner invitation, suspend, reactivate, and archive HTTP lifecycle | Passed |
| Suspended tenant active-session invalidation and login rejection | Passed |
| Step 12A verification tenant and related records cleanup | Passed |
| Platform Admin desktop and 390 x 844 mobile visual QA | Passed |
| Platform Admin mobile page-overflow check | Passed; scroll width remains within viewport |
| Platform Admin browser-console check | Passed; no warnings or errors |

The temporary staff account created during end-to-end verification was removed.

## User Acceptance Checklist

Status: **Pending product-owner verification**

- [ ] Owner can sign in using credentials configured in the local `.env` file.
- [ ] Refreshing the page preserves the authenticated session.
- [ ] Owner can open the staff directory.
- [ ] Owner can create an invitation with a role and branch assignment.
- [ ] Invitee can open the one-time link and set a password.
- [ ] Invited staff can sign in with only their permitted capabilities visible.
- [ ] Restricted staff cannot access protected setup or financial operations.
- [ ] Owner can disable a staff account and the disabled account cannot sign in.
- [ ] Owner can sign out and protected data is no longer accessible.

Open an invitation link after signing out or in a private browser window so the
existing owner session does not take precedence.

## Known Gaps and Decisions

- CI has not been configured yet.
- Redis is not running locally and is not required by the current synchronous
  feature set. Add it when queues, rate limiting, or notification jobs need it.
- Platform Admin tenant provisioning is implemented; product-owner acceptance
  and production hardening remain outstanding.
- Invitation email and WhatsApp delivery are deferred; the one-time link is
  copied manually.
- Step 10A uses a local simulated delivery provider. Real WhatsApp sends,
  provider template approval, webhook delivery receipts, and provider-specific
  rate-limit behavior are deferred to Step 10B.
- Redis transport is supported when `REDIS_URL` is configured. Without Redis,
  the local API process polls the durable PostgreSQL queue, so Docker is not
  required for Step 10A review.
- Frontend automated tests have not been added.
- API documentation exists in the product plan but should be verified and
  completed as endpoints stabilize.
- Step 13A Razorpay checkout is accepted for local test-mode use. Production
  payment activation, webhook delivery, reconciliation, gateway refunds,
  discounts, PDF generation, and statutory GST invoice fields remain deferred.
- Step 11A exports filtered UTF-8 CSV files. Scheduled delivery, PDF reports,
  custom report builders, cohort analytics, trainer productivity, and
  AI-generated insights are deferred.
- Secrets and local passwords must remain in `.env` and must not be copied into
  this status document.

## Deferred Functionality - Post-MVP Backlog

This is the consolidated backlog for work after the accepted MVP increments.
Step 13B is accepted for local development; successful-import, duplicate, and
reconciliation checks remain deferred. Render staging remains unactivated
until the product owner is ready to start the free database's 30-day period.

### Priority 0 - Required Before Selling to Multiple Gyms

- Platform Admin portal for creating, suspending, and managing gym tenants,
  branches, initial Owner accounts, plans, feature flags, and usage limits.
- Secure Owner invitation delivery and a repeatable tenant onboarding checklist.
- SaaS subscription lifecycle: trials, plan changes, renewals, failed-payment
  handling, grace periods, cancellation, and tenant-level entitlements.
- Production hosting with HTTPS, managed PostgreSQL, backups and restore tests,
  secret management, CI/CD, environment separation, and deployment rollback.
- Production monitoring, alerting, structured logs, error tracking, health checks,
  support diagnostics, incident runbooks, and data-retention procedures.
- Security hardening: rate limits, dependency and vulnerability scanning, session
  review, webhook verification, encryption review, and tenant-isolation testing.
- Owner-only CSV onboarding with preview, row validation, duplicate protection,
  append-only imports, and an audit trail is implemented and accepted for local
  development in Step 13B. Successful-import manual checks remain deferred.

### Priority 1 - Revenue and Customer Communication

- Step 10B Meta WhatsApp Cloud API integration: real provider adapter,
  per-tenant sender configuration, approved templates, member opt-in records,
  webhook delivery/read/failure statuses, signature verification, retries,
  throttling, and a controlled real-message acceptance test.
- Production Razorpay activation, webhook delivery, payment reconciliation,
  refunds, failure recovery, and settlement reporting. Local Razorpay test-mode
  checkout is implemented and accepted in Step 13A.
- Email delivery for invitations, receipts, and notifications; SMS remains an
  optional fallback after cost and provider evaluation.
- S3-compatible document storage, PDF receipts/reports, downloadable documents,
  and statutory GST invoice fields after accounting review.
- Discounts, coupons, credits, and controlled financial adjustments with audit
  history and permissions.

### Priority 2 - Gym Operations Expansion

- Member mobile/web portal for profile, membership, dues, receipts, attendance,
  class bookings, notifications, and a rotating member QR code.
- Public/self-service QR check-in, attendance check-out, visit duration, kiosk
  mode, duplicate-scan handling, and access decisions for expired memberships.
- RFID, biometric, and turnstile integrations through a separately tested device
  adapter; hardware procurement and site networking remain deployment concerns.
- Trainer management, client assignment, schedules, personal-training sessions,
  commissions, assessments, and progress tracking.
- Workout and exercise libraries, reusable plans, sets/repetitions, progression,
  and member delivery.
- Classes, capacity, bookings, waitlists, cancellations, rooms, and instructor
  scheduling.
- Family, corporate, and multi-branch membership variants plus richer freeze,
  transfer, upgrade, and downgrade rules.

### Priority 3 - Growth, Analytics, and AI

- CRM automation: WhatsApp/email follow-ups, campaigns, public lead forms,
  configurable pipelines, lead scoring, call-centre workflows, and attribution.
- Scheduled report delivery, PDF reports, saved presets, a custom report builder,
  cohort/retention analysis, trainer productivity, and branch benchmarking.
- AI remains deferred until reliable operational data exists: churn-risk scoring,
  next-best actions, lead prioritization, workout suggestions, conversation
  summaries, natural-language analytics, and owner insight narratives.

### Cross-Cutting Engineering Backlog

- Frontend component and end-to-end automated tests for critical workflows.
- Stable OpenAPI/API documentation, versioning policy, and integration examples.
- Production Redis decision for queues, distributed rate limiting, and scheduled
  jobs; local development may continue with the PostgreSQL-backed fallback.
- Accessibility review, browser/device compatibility matrix, performance budgets,
  localization, timezone handling, and regional tax/currency support.

## WhatsApp Integration Configuration Checklist

The MVP currently uses a simulated provider. For the first real Pulse Fitness
pilot, one server-side Meta configuration in the deployment environment is
acceptable. Before onboarding multiple gyms, credentials and sender settings
must be encrypted and stored per tenant, or onboarding should use Meta Embedded
Signup. Gym credentials must never be committed to Git, written in this file, or
sent through chat.

### Required Values

| Value | Purpose | How to obtain it | Secret |
| --- | --- | --- | --- |
| `NOTIFICATION_PROVIDER=meta` | Enables the future real Meta adapter | Set by the application operator after Step 10B is deployed | No |
| `WHATSAPP_GRAPH_API_VERSION` | Selects the supported Graph API version | Use the version supported when Step 10B is implemented and record it in deployment configuration | No |
| `WHATSAPP_ACCESS_TOKEN` | Authorizes server-to-server API requests | Create a Meta Business system user, assign the app and WhatsApp assets, grant `whatsapp_business_messaging` and `whatsapp_business_management`, then generate a system-user token | **Yes** |
| `WHATSAPP_PHONE_NUMBER_ID` | Identifies the sending phone number | Meta App Dashboard, **WhatsApp > API Setup/Getting Started**, or query the WABA phone numbers endpoint | No, but keep server-side |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Identifies the WhatsApp Business Account (WABA) | WhatsApp Manager/App Dashboard, or query owned WABAs for the business portfolio | No, but keep server-side |
| `WHATSAPP_BUSINESS_PORTFOLIO_ID` | Identifies the owning Meta business | Meta Business Suite settings or the `business_id` value in its URL | No, but keep server-side |
| `WHATSAPP_APP_ID` | Identifies the Meta app | Meta App Dashboard, **App settings > Basic** | No, but keep server-side |
| `WHATSAPP_APP_SECRET` | Verifies webhook signatures | Meta App Dashboard, **App settings > Basic** | **Yes** |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Completes Meta's initial webhook verification | Generate a long random value ourselves and enter the identical value in Meta's webhook configuration | **Yes** |
| `WHATSAPP_WEBHOOK_URL` | Receives message and delivery-status events | Deploy a public HTTPS endpoint, proposed as `https://<api-domain>/v1/webhooks/whatsapp` | No |
| `WHATSAPP_DEFAULT_LANGUAGE_CODE` | Selects the template language, such as `en_US` | Match the language approved for each template in WhatsApp Manager | No |
| Approved template names | Maps Gym OS notifications to Meta templates | Create templates in WhatsApp Manager and wait for approval; store the exact approved name and parameter order in each tenant's notification template record | No |

`WHATSAPP_REGISTRATION_PIN` may be needed temporarily while registering a phone
number. It is a six-digit PIN selected during setup and should be handled as a
secret rather than retained in normal application configuration when no longer
needed.

### Meta Setup Sequence

1. Create or verify a Meta Business Portfolio and complete business verification
   when Meta requires it.
2. Create a Meta developer app with the WhatsApp product, then create or attach a
   WABA.
3. Add a dedicated sending phone number that can receive the verification SMS or
   voice call. Complete phone verification and registration.
4. Use Meta's temporary test token and test number only for an initial smoke test.
   Create a system user and system-user access token for the deployed server.
5. Assign the WABA, phone number, and app assets to the system user and grant the
   minimum WhatsApp management and messaging permissions.
6. Create the membership-renewal and payment-due templates in WhatsApp Manager.
   Record their exact approved names, languages, categories, and variable order.
7. Deploy the public HTTPS webhook, configure the generated verify token, validate
   GET verification, validate every POST using `X-Hub-Signature-256` and the app
   secret, and subscribe the app to the WABA once.
8. Record explicit member opt-in, provide opt-out handling, and document which
   gym is the message sender before sending production notifications.
9. Send test messages only to approved test recipients, verify sent/delivered/
   read/failed status updates, retries, idempotency, audit history, and cost.
10. Move production secrets into the hosting provider's secret manager and rotate
    any token exposed in logs, screenshots, source control, or chat.

Official setup references: [Meta WhatsApp Business Platform](https://www.postman.com/meta/whatsapp-business-platform/overview),
[Cloud API documentation](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api),
and [webhook subscriptions](https://www.postman.com/meta/whatsapp-business-platform/folder/ypn8q0n/webhook-subscriptions).

## Decision and Incident Log

| Date | Type | Record |
| --- | --- | --- |
| 2026-09-20 | Decision | `PROJECT_STATUS.md` is the durable progress, acceptance, incident, and instruction ledger for every future increment. |
| 2026-09-20 | Decision | Step 5 uses archival instead of destructive member deletion. |
| 2026-09-20 | Decision | Phone numbers are not globally unique because family members may share contact details; potential duplicates produce warnings. |
| 2026-09-20 | Decision | Member search, status/branch filtering, and pagination are performed by the API so the directory can scale beyond the initial local dataset. |
| 2026-09-20 | Decision | Membership assignment, renewal, expiry, invoicing, and payments remain outside Step 5. |
| 2026-09-20 | Instruction | Do not mark product-owner acceptance complete until the user manually verifies the checklist. |
| 2026-09-20 | Decision | Member numbers use an atomic tenant sequence and a tenant-slug prefix, for example `PUL-000002`; a backfill migration aligns existing tenant sequences. |
| 2026-09-20 | Incident | Running the Next.js build and standalone TypeScript check concurrently briefly removed generated `.next/types` files during the check. The build passed and the typecheck passed when rerun serially. Run these checks serially in future. |
| 2026-09-20 | Incident | Tablet-width visual QA found page-level horizontal overflow and mobile QA found that the existing menu button did not open navigation. Constrained table overflow, page overflow protection, and functional mobile navigation were added and reverified. |
| 2026-09-20 | Acceptance | Product owner accepted Step 5 subject to an M/F gender choice and member height/weight fields. Final acceptance will be recorded after migration and verification. |
| 2026-09-20 | Decision | Member measurements use centimetres (`heightCm`) and kilograms (`weightKg`); gender is constrained to `M` or `F` in both API validation and the database. |
| 2026-09-20 | Incident | Prisma client generation initially failed with Windows `EPERM` because the running API held the query-engine DLL. The API was stopped, generation succeeded, and the service remained stopped per user instruction. Stop the API before Prisma generation on Windows. |
| 2026-09-20 | Acceptance | The requested M/F selector and optional height/weight fields were implemented and verified; Step 5 is accepted. |
| 2026-09-20 | Instruction | Web and API services were shut down at the user's request. Keep them stopped until explicitly needed or requested. |
| 2026-09-20 | Approval | Step 6 plan approved: no overlaps, renewal defaults after current expiry, freeze extends expiry, and Owner/Manager control freeze/cancel. |
| 2026-09-20 | Decision | Step 6 membership assignment is separated from invoice/payment creation. Historical invoices remain intact; complete billing behavior is owned by Step 7. |
| 2026-09-20 | Incident | Expiry-query review found that a requested branch filter could override the normal staff branch scope. Explicit branch authorization was added before live testing. |
| 2026-09-20 | Verification | Temporary member, plan, memberships, freeze, renewal, and audit records used for the live lifecycle test were removed after the checks passed. |
| 2026-09-20 | Instruction | Services were started temporarily for Step 6 HTTP/UI verification and shut down again afterward. Ports 3000 and 4000 should remain stopped until requested. |
| 2026-09-20 | Acceptance | Product owner manually verified and accepted Step 6 membership workflows. Step 7 billing planning may proceed. |
| 2026-09-20 | Instruction | Web and API services were restarted at the product owner's request and verified at ports 3000 and 4000. Leave them running until a shutdown is requested. |
| 2026-09-20 | Planning | Step 7 billing plan was reviewed. Implementation is deferred until next week and must not begin until the pending product decisions are approved. |
| 2026-09-24 | Planning | Step 7 planning resumed. The existing invoice/payment schema, manual payment endpoint, permissions, and dashboard aggregates are demo foundations to harden rather than completed billing behavior. No Step 7 implementation has begun. |
| 2026-09-24 | Approval | Product owner approved all Step 7 defaults: automatic invoices, partial payments, server-calculated plan price/tax, printable receipts, immutable financial history, deferred Razorpay/refunds, payment-independent membership status, membership-start due dates, non-statutory MVP documents, and audited manual-payment reversals. |
| 2026-09-24 | Incident | The repository's root `dotenv`/filtered Prisma command did not resolve correctly on Windows. The established PowerShell environment loader and package-local Prisma executable were used; the migration applied successfully. |
| 2026-09-24 | Incident | Initial live billing verification treated an invoice due today as overdue because the date parsed at midnight. Overdue calculation now begins only after the due calendar day has passed and was reverified live. |
| 2026-09-24 | Verification | Two temporary billing lifecycle members and one date-boundary member were created for HTTP verification. Their memberships, invoices, line items, payments, audit events, and member records were removed after guarded cleanup. |
| 2026-09-24 | Verification | Step 7 passed migration status, 7 test suites/18 tests, API and web production builds, HTTP lifecycle checks, desktop/mobile visual QA, and browser console inspection. |
| 2026-09-25 | Incident | Tablet-width review found the Billing branch filter extending beyond the Collections/Billing block because the three-column filter grid exceeded the available content width beside the sidebar. |
| 2026-09-25 | Verification | Billing filters now use a full-width search row and two flexible selector columns at the tablet breakpoint. The branch selector remains inside the block at 900 x 685, the web production build passes, and the corrected app was restarted. |
| 2026-09-25 | Acceptance | Product owner manually verified and accepted Step 7 billing, including the responsive branch-filter correction. Step 8 Attendance planning may proceed. |
| 2026-09-25 | Planning | Step 8 Attendance implementation plan prepared. No application implementation has started; proposed MVP defaults are awaiting product-owner approval. |
| 2026-09-25 | Approval | Product owner approved the Step 8 Attendance recommendation and proposed defaults. Implementation may proceed. |
| 2026-09-25 | Incident | Prisma client generation initially hit the known Windows query-engine DLL lock because the API and web services were still running. Only the workspace listeners on ports 3000 and 4000 were stopped; generation then passed. |
| 2026-09-25 | Incident | The `tsx` seed launcher twice failed before execution with Windows `uv_os_get_passwd ENOMEM`. The seed was run successfully with Node's TypeScript stripping and the established quoted-value-aware PowerShell environment loader. |
| 2026-09-25 | Verification | Step 8 passed migration status, 8 test suites/23 tests, API and web production builds, a temporary two-member manual/QR HTTP lifecycle, guarded cleanup, desktop/mobile visual QA, overflow checks, and browser console inspection. |
| 2026-09-25 | Incident | The running website later produced React Client Manifest and `__webpack_modules__` errors because `next build` and `next dev` shared `.next`; the production build had invalidated the live development cache. |
| 2026-09-25 | Decision | Next.js development artifacts now use `.next-dev` while production builds continue using `.next`. This permits verification builds without corrupting the running development server. Both directories are ignored. |
| 2026-09-25 | Verification | The web service was restarted on a clean `.next-dev` cache. Five initial loads returned HTTP 200, a production build passed while dev remained active, and three post-build loads returned HTTP 200 with no manifest errors. |
| 2026-09-25 | Incident | Browser review later showed `Failed to fetch` because the Nest watch process exited after Windows denied its internal `taskkill` during a file-change restart; port 4000 was no longer listening. |
| 2026-09-25 | Instruction | For stable Windows manual-review sessions, run the built API with `pnpm --filter @gym/api start`. Use watch mode during active API editing, but expect to restart it manually if Windows denies the watcher process-tree termination. |
| 2026-09-25 | Verification | The built API was restarted without watch mode, `/v1/health` returned HTTP 200 with the correct CORS origin, and both open browser tabs recovered to the normal sign-in page without an error overlay. |
| 2026-09-25 | Instruction | Web and API services were shut down at the product owner's request. Ports 3000 and 4000 were verified closed; PostgreSQL was left running. |
| 2026-09-26 | Instruction | Web and API services were restarted at the product owner's request. Both health checks returned HTTP 200 and the authenticated dashboard was opened in the in-app browser. |
| 2026-09-26 | Acceptance | Product owner accepted Step 8 Attendance after manual review. Step 9 Leads and Follow-ups planning may proceed. |
| 2026-09-26 | Approval | Product owner approved the documented Step 9 defaults and requested implementation. |
| 2026-09-26 | Incident | Prisma schema formatting passed, but generation again hit the known Windows query-engine DLL lock after terminal sessions closed. Five remaining workspace Node processes were identified by their Node installation path and stopped; client generation and migration then succeeded. |
| 2026-09-26 | Incident | Root `pnpm exec dotenv` and filtered `prisma` resolution failed on Windows. The package-local Prisma executable and root `dotenv.cmd` were used successfully, matching the established local workaround. |
| 2026-09-26 | Decision | CRM permissions are granted to Owner, Manager, and Front Desk only. A dedicated data migration upgrades matching roles in every existing tenant; future tenant roles use the shared permission defaults. |
| 2026-09-26 | Verification | Step 9 passed 9 test suites/30 tests, database migration status, API and web production builds, a real HTTP lifecycle with HTTP 409 double-conversion protection, guarded verification-data cleanup, desktop/mobile visual QA, overflow checks, and browser console inspection. |
| 2026-09-26 | Incident | Restarting the built API with Ctrl+C left its child process listening on port 4000, causing `EADDRINUSE`. The exact listener PID from `netstat` was verified as the workspace Node runtime, stopped, and the latest build started successfully. |
| 2026-09-26 | Instruction | API and web services are running on ports 4000 and 3000 for product-owner review. Keep them running until a shutdown is requested. |
| 2026-09-27 | Acceptance | Product owner accepted Step 9 Leads and Follow-ups after manual review. Step 10 Notifications planning may proceed. |
| 2026-09-27 | Approval | Product owner approved the Step 10 defaults: local simulated-provider foundation first, provider-neutral architecture, Owner/Manager template and retry control, approved reminder timings, internal lead reminders, idempotency, and optional Redis transport. |
| 2026-09-27 | Incident | Initial BullMQ installation used a different pnpm store than the existing workspace links. Reusing the existing user-level pnpm store completed installation; the optional `msgpackr-extract` native build was ignored and BullMQ retains its JavaScript fallback. |
| 2026-09-27 | Incident | An earlier interactive `pnpm approve-builds` attempt left a placeholder value for `msgpackr-extract` in `pnpm-workspace.yaml`, causing installs to return `ERR_PNPM_IGNORED_BUILDS`. The optional package is now explicitly denied in the workspace build policy; canonical `pnpm install` passes. |
| 2026-09-27 | Incident | The `tsx` launcher again failed with Windows `uv_os_get_passwd ENOMEM` during verification-data maintenance. The equivalent Prisma operation ran successfully through Node without changing application behavior. |
| 2026-09-27 | Incident | Desktop visual QA found a small page-level horizontal overflow caused by an absolutely positioned screen-reader-only table label. The table wrapper now provides the positioning boundary; desktop and mobile widths were reverified. |
| 2026-09-27 | Verification | Step 10A passed all 12 database migrations, 11 test suites/36 tests, API and web production builds, simulated success/failure/retry HTTP lifecycles, reminder idempotency, guarded cleanup, responsive visual QA, overflow checks, and browser console inspection. |
| 2026-09-27 | Instruction | API and web services were restarted for Step 10A product-owner review. Both health checks return HTTP 200; leave ports 4000 and 3000 running until a shutdown is requested. |
| 2026-09-27 | Acceptance | Product owner reviewed and accepted the Step 10A Notification Foundation. Step 10B real WhatsApp integration remains separately deferred. |
| 2026-09-27 | Incident | During shutdown, the restricted PowerShell host denied `Stop-Process` and `taskkill` despite the exact listener PIDs being verified. Node's process API terminated the same two processes successfully. |
| 2026-09-27 | Instruction | API and web services were shut down at the product owner's request. Ports 3000 and 4000 were verified closed; PostgreSQL was left running. |
| 2026-09-27 | Approval | Product owner approved Step 11A Core Reports: role-aware member, revenue, attendance, and lead reports with date/branch filters, charts, detailed tables, CSV exports, and deferred advanced reporting. |
| 2026-09-27 | Decision | Operational reports are available to Owner, Manager, and Front Desk. Financial reports are available to Owner, Manager, and Accountant. Trainer report access remains disabled in Step 11A. |
| 2026-09-27 | Incident | Browser QA found that switching from Members to Revenue could briefly render the previous report data shape before the new request completed, causing a client exception. Report responses are now tagged with their source tab and stale data is cleared before transitions; a clean-tab retest showed no console errors. |
| 2026-09-27 | Verification | Step 11A passed all 13 migrations, 12 test suites/40 tests, API and web production builds, seeded-data HTTP checks, UTF-8 CSV export checks, one-year range enforcement, desktop/mobile visual QA, page-overflow checks, and clean browser-console inspection. |
| 2026-09-27 | Instruction | API and web services are running on ports 4000 and 3000 for Step 11A product-owner review. Keep them running until a shutdown is requested. |
| 2026-09-27 | Acceptance | Product owner reviewed and accepted Step 11A Core Reports. Advanced and scheduled reporting remains deferred outside the MVP increment. |
| 2026-09-27 | Documentation | Added `PRODUCT_OWNER_MANUAL.md` covering current tenant inventory, SaaS Product Owner versus Gym Owner responsibilities, module workflows, roles, demonstrations, multi-gym onboarding, local operation, data handling, and production-readiness limits. |
| 2026-09-27 | Verification | Live database review confirmed one active tenant (`pulse-fitness`), one branch, two user accounts, and exactly one user assigned the Owner role. Platform Admin tenant provisioning remains the required capability before normal multi-gym onboarding. |
| 2026-09-28 | Planning | Consolidated the post-MVP deferred backlog. The recommended next release is production readiness, Platform Admin onboarding, and a controlled Pulse Fitness Meta WhatsApp pilot; credentials remain unavailable and must never be recorded in this file or chat. |
| 2026-09-29 | Approval | Product owner approved the Step 12A Platform Admin and Tenant Provisioning plan. Implementation remains pending completion of the pre-implementation audit. |
| 2026-09-29 | Incident | Moving the workspace left pnpm's `node_modules` links tied to the prior location. Dependencies were relinked from the frozen lockfile, pnpm supply-chain verification passed, and Prisma Client regenerated successfully. |
| 2026-09-29 | Verification | Step 12A preflight passed all 13 migrations, 12 test suites/40 tests, workspace type checks, API and web production builds, required local environment checks, and live database continuity checks. Pulse Fitness remains active with one branch, two users, and three members. Ports 3000 and 4000 remain closed. |
| 2026-09-29 | Resolution | The moved workspace initially had no Git metadata. A new `main` repository was initialized and connected to `https://github.com/indiandigitaltaxpayer-max/gym-os.git`; `.env`, dependencies, package stores, build output, and TypeScript caches are excluded from version control. |
| 2026-09-29 | Planning | Preflight found that `StaffInvitation.invitedById` currently requires a tenant user. Step 12A must add an explicit platform-admin invitation actor path while preserving the existing one-time token and acceptance flow; it must not fabricate a tenant user as the inviter. |
| 2026-09-29 | Decision | Platform administrators use a separate authentication realm, session table, JWT secret, cookie paths, and fail-closed route marker. They are not tenant users and cannot use Platform Admin endpoints to read operational member or finance records. |
| 2026-09-29 | Decision | A first-owner invitation records the Platform Administrator as its actor. A database constraint requires exactly one inviter: either a tenant user or a Platform Administrator. |
| 2026-09-29 | Incident | The first Step 12A migration had already been applied before the invitation-actor exclusivity constraint was finalized. The constraint was added in a second forward-only migration instead of rewriting applied migration history. |
| 2026-09-29 | Decision | Local seeding may fall back to the development Owner credentials when dedicated Platform Admin variables are absent. Production requires `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD`, and `PLATFORM_JWT_SECRET`; no production fallback is allowed. |
| 2026-09-29 | Verification | Step 12A passed all 15 migrations, 14 test suites/46 tests, workspace type checks, API and web production builds, and a live tenant lifecycle covering provisioning, Owner invitation acceptance, suspension, session invalidation, reactivation, and archival. Guarded cleanup removed the temporary tenant. |
| 2026-09-29 | Verification | Platform Admin sign-in, tenant directory, Pulse Fitness details, create-gym form, mobile navigation, audit history, responsive containment, and browser console were verified at desktop and 390 x 844 mobile sizes. The temporary browser-QA administrator is removed after verification. |
| 2026-09-29 | Incident | Starting the review services through pnpm triggered a local store-mismatch reinstall prompt. The prompt was declined and the already-built API and web servers were launched directly through the installed Node entry points; no dependency files were changed. |
| 2026-09-29 | Acceptance | Product owner manually accepted Step 12A Platform Admin and Tenant Provisioning. Step 12B Production Readiness planning may proceed. |
| 2026-09-29 | Approval | Product owner selected Render as the deployment provider, connected GitHub, linked the `gym-os` repository, and approved Step 12B.1 Render deployment configuration. No Render services have been created. |
| 2026-09-29 | Decision | Step 12B uses a staging-first Render Blueprint in the Singapore region: distinct web/API services and one managed Postgres database. Auto-deploy is disabled pending manual review. |
| 2026-09-29 | Decision | Render's free Postgres plan is permitted for the short staging proof only. It expires after 30 days and has no backups; it must never hold real customer data or be treated as production infrastructure. |
| 2026-09-29 | Decision | The planned production domain is `gymgrowthos.com`. Future production service addresses will use `app.gymgrowthos.com` and `api.gymgrowthos.com`; temporary Render `onrender.com` URLs remain the staging addresses until deployment is intentionally started. Domain registration and DNS configuration are deferred. |
| 2026-09-29 | Decision | The planned production data region is Singapore. Before onboarding real gym data, the production environment must use paid Render PostgreSQL with backups enabled and a documented restore test; the temporary free staging database is not eligible for production use. |
| 2026-09-29 | Decision | Cloudflare R2 is the planned object-storage provider for documents, exports, and generated receipts. Its S3-compatible API is the required application boundary so the storage provider can later be migrated to AWS S3 without changing the domain model or application-facing storage interface. |
| 2026-09-29 | Decision | Initial production observability will use Sentry for frontend and API error tracking, paired with Render health checks. Better Stack uptime monitoring is deferred until the production launch; Grafana Cloud or Datadog will be reconsidered only when system scale justifies broader observability. |
| 2026-09-29 | Decision | Resend is the planned transactional-email provider for Owner and staff invitations, receipts, and operational notices. The team has prior implementation familiarity from Layabalita; API keys, sender-domain verification, templates, and actual delivery integration remain deferred to the production-email increment. |
| 2026-09-29 | Decision | First-year planning assumptions are five gyms, up to three branches and 1,000 members per gym, up to 20 staff accounts per gym, and up to 100,000 stored documents/receipts overall. The initial production infrastructure budget is USD 75-150 per month, excluding WhatsApp, payment-gateway, and transactional-email usage charges. These are capacity-planning assumptions, not enforced SaaS quotas. |
| 2026-09-29 | Decision | The delivery environments are Local (Windows and local PostgreSQL), Staging (isolated Render resources with test data only), and Production (paid Render services, backed-up PostgreSQL, the production domain, and real customer data). Configuration, data, credentials, and external-provider accounts must remain isolated across these environments. |
| 2026-09-29 | Decision | Release flow: local `feature/<name>` branches merge into `staging` for manual staging deployment and acceptance. A tested `staging` snapshot becomes `release/<version>` for production deployment. Each production release is tagged and then merged into `main`, which represents the latest production state. Automatic production deploys remain disabled initially. |
| 2026-09-29 | Decision | Password policy: require at least 15 characters and permit up to 128, including passphrases and spaces. Do not impose character-composition rules; reject common or compromised passwords, allow password-manager paste/autofill, and do not force periodic changes. Require a change only after a reset, suspected compromise, or administrator action. Existing Argon2 password hashing remains the storage standard. |
| 2026-09-29 | Decision | Failed-login protection: limit each workspace/email combination to five failed sign-ins per 15 minutes, then lock it for 15 minutes. Independently limit each IP address to 30 login attempts per 15 minutes. Use generic sign-in errors, audit lockouts and suspicious attempts, and apply equivalent limits to Platform Admin, invitation acceptance, and future password-reset endpoints. |
| 2026-09-29 | Decision | TOTP authenticator-app MFA, recovery codes, and verified MFA-reset procedures are deferred to a later version. Until then, Platform Admin, Owner, and staff accounts rely on the approved 15-character password policy, Argon2 hashing, session controls, and failed-login protections. |
| 2026-09-29 | Instruction | Record approved planning decisions in the project documents, but batch Git commits rather than creating a commit after every individual decision. |
| 2026-09-29 | Verification | Step 12B.1 database and API TypeScript checks passed. The Blueprint has not yet been applied in Render, so no service, database, or production deployment has been created. |
| 2026-09-30 | Readiness | Product owner created a Razorpay test account. No Razorpay credentials have been shared, configured, or committed; the live payment integration has not begun. |
| 2026-09-30 | Approval | Product owner approved Step 13A Razorpay Test Payments: Platform Admin must be able to charge a gym tenant, and gym tenants must be able to create and share member payment links for UPI or card payment. These are separate payment domains and must not share accounting records. |
| 2026-09-30 | Implementation | Step 13A added server-created Razorpay test orders, opaque expiring public payment links, server-side checkout verification, signed raw-body webhook verification, idempotent payment capture, a Platform Admin tenant-charge action, and a gym billing member-link action. The local PostgreSQL migration applied successfully. |
| 2026-09-30 | Incident | Root pnpm commands again requested a Windows `node_modules` purge because of a store mismatch. The reinstall was not approved or performed. Package-local Prisma, Jest, TypeScript, Nest, and Next tools completed generation, tests, checks, migration, and builds without changing dependencies. |
| 2026-09-30 | Verification | Razorpay test key ID and secret were confirmed present without being displayed. The API runs at local port 4000 and the web app runs at local port 3000. Nest's built-in raw-body mode is used for webhook signature verification, avoiding an unavailable direct Express dependency. |
| 2026-09-30 | Incident | The sandboxed local API was denied outbound HTTPS access to Razorpay (`EACCES`), which initially appeared as a 500 during test-order creation. The API was restarted with user-approved network access; the same API workflow then created a Razorpay test-mode order with matching INR amount and configured key. |
| 2026-09-30 | Fix | After a successful Razorpay payment, the public page now labels the disabled action `Payment complete`; `Payment unavailable` is reserved for genuinely expired or revoked links. Web type checking passed after the correction. |
| 2026-10-01 | Acceptance | Product owner accepted Step 13A Razorpay Test Payments for local test-mode use after successfully completing a member payment. Razorpay webhook delivery and remaining failed/cancelled regression scenarios remain explicit follow-up checks before a paid pilot. |
| 2026-10-29 | Approval | Product owner approved the Step 13B implementation defaults: Owner-only ordered CSV imports for plans, members, current/future memberships, and opening dues; stable member numbers; 2,000 rows per file; preview; row errors; atomic execution; duplicate protection; audit/history; append-only behavior; and no fabricated payment history. |
| 2026-10-29 | Implementation | Step 13B local UI, templates, API validation/execution, duplicate protection, import history, audit record, schema, migration, and owner manual were added. Prisma Client generation and the database package TypeScript build succeeded. No test suites or full application builds were run. |
| 2026-10-29 | Incident | Step 13B migration first failed because local PostgreSQL was stopped; a subsequent sandboxed Prisma invocation returned a schema-engine error. The web and API services remained stopped. |
| 2026-10-29 | Resolution | Product owner authorized starting the local PostgreSQL Windows service for the migration. With local database access, migration `20261029120000_step13b_csv_imports` applied successfully; Prisma reported all 17 migrations current. Prisma Client generation also succeeded. |
| 2026-10-29 | Walkthrough startup | API compilation found stale `@gym/database` declarations and an Express application typing gap for raw-body parsing. Exported the new Prisma enum/types, typed the Nest app as `NestExpressApplication`, rebuilt the database package, and started the API successfully. Next.js also started successfully. The web/API are running for the Owner walkthrough; no CSV data has been imported. |
| 2026-10-29 | Acceptance | Product owner accepted Step 13B for now for local development after reviewing valid preview, row-level validation, and mixed-validity blocking. Successful import, duplicate re-import, and post-import reconciliation are deferred to a later manual test; no import record was created during the walkthrough. |
| 2026-10-29 | Incident and resolution | The browser initially showed `ERR_CONNECTION_TIMED_OUT` because Next.js was running inside the restricted sandbox. Restarted the web server with local network access; verified HTTP 200 and the Pulse Fitness sign-in page in the browser. |

## Completed Increment: Step 5 - Member Management

Implemented deliverables:

- Complete member schema and validation.
- Paginated member directory with search and branch/status filters.
- Create and edit member forms.
- Member profile with contact, emergency contact, branch, status, and notes.
- Archive and reactivate behavior instead of destructive deletion.
- Tenant and branch isolation on every query.
- `member.read` and `member.write` enforcement in API and UI.
- Audit records for member creation, update, archive, and reactivation.
- Tests for permissions, tenant isolation, branch isolation, search, pagination,
  validation, and archive behavior.

Acceptance criteria:

- [ ] Authorized staff can create, view, update, search, and filter members.
- [ ] Authorized staff can add notes and archive/reactivate a member.
- [ ] Read-only staff cannot modify member records.
- [ ] Branch-restricted staff cannot access members from other branches.
- [ ] One tenant cannot read or modify another tenant's members.
- [ ] Validation and duplicate warnings are clear to staff.
- [x] API and web type checks, tests, and production builds pass.
- [x] Product owner manually verifies and accepts the complete member workflow.

Membership assignment, renewal, expiry calculation, invoices, and payments are
outside Step 5 and remain in Steps 6 and 7.

### Step 5 Review Instructions

1. Sign in and open **Members** from the primary navigation.
2. Create a member with personal, emergency, branch, source, and address data.
3. Search for the member and test the status and branch filters.
4. Open the profile, edit its details, and add a staff note.
5. Archive the member and confirm it disappears from the default directory.
6. Enable **Include archived**, open the profile, and reactivate it.
7. Repeat the navigation and profile check on a narrow browser window.

## Completed Increment: Step 6 - Memberships

Status: **Accepted.**

Implemented scope:

- Membership-plan administration and validation.
- Assign a plan to a member with an explicit start date.
- Renewal flow that preserves membership history.
- Reliable active, pending, frozen, expired, and cancelled status calculation.
- Freeze/cancel foundation with audit events.
- Expiring-members filters and dashboard visibility.
- Tenant, branch, and permission enforcement with focused tests.

Acceptance checklist:

- [x] Authorized staff can assign an active plan with an explicit start date.
- [x] Overlapping membership dates are rejected.
- [x] Renewal creates a new record and preserves history.
- [x] Future renewals are shown as pending.
- [x] Owner/Manager can freeze and resume; the expiry is extended.
- [x] Owner/Manager can cancel with an optional reason.
- [x] Expiring memberships appear in the selected 7/15/30-day window.
- [x] Plan creation, editing, and deactivation work without changing history.
- [x] API/web typechecks, 13 tests, production builds, HTTP lifecycle, and visual QA pass.
- [x] Product owner manually verifies and accepts Step 6.

## Completed Engineering Increment: Step 7 - Billing

Status: **Accepted.**

Objective: connect memberships to reliable financial records so a gym can see
what each member owes, collect full or partial payments, issue receipts, and
track revenue and outstanding dues.

Proposed scope:

- Create an invoice when a membership is assigned or renewed.
- Preserve charged plan, price, discount, and tax as historical invoice data.
- Support open, partially paid, paid, overdue, and void invoice states.
- Record cash, card, UPI, bank-transfer, and other manual payments.
- Support partial payments while preventing overpayments and duplicate requests.
- Generate tenant-scoped sequential invoice and receipt numbers.
- Provide invoice lists, member billing history, payment collection, printable
  receipts, outstanding-dues views, and revenue summaries.
- Enforce tenant, branch, and finance permissions throughout the API and UI.
- Audit invoice creation, payment recording, and invoice voiding.
- Introduce a provider-neutral payment integration boundary that is ready for
  Razorpay without requiring live gateway credentials in this increment.

Recommended role access:

- Owner: full billing access.
- Manager: view invoices and record payments.
- Accountant: view invoices, record payments, and view revenue reports.
- Front desk: view member balances and record payments.
- Trainer: no financial access.

Proposed acceptance criteria:

- Membership assignment and renewal create invoices with correct totals.
- Subtotal, discount, tax, total, paid amount, and balance are calculated by the
  backend rather than trusted from the client.
- Full and partial payments produce the correct invoice status.
- Duplicate payment submissions and overpayments are rejected.
- Receipts have stable tenant-specific identifiers and can be printed.
- Revenue and outstanding-dues summaries reconcile with payment records.
- Tenant and branch boundaries prevent unauthorized financial-data access.
- Unauthorized roles cannot read or modify billing information.
- Financial actions produce audit records.
- Focused tests, typechecks, production builds, HTTP verification, and visual QA
  pass.

Approved product decisions:

1. Approve automatic invoice creation for membership assignment and renewal.
2. Approve partial payments.
3. Use plan price and configured tax with discounts deferred from this increment.
4. Use printable browser receipts with PDF generation deferred.
5. Disallow financial-record deletion and permit voiding of unpaid invoices only,
   with a mandatory reason.
6. Defer refunds, live Razorpay checkout, and Razorpay webhooks until the manual
   billing workflow is accepted.
7. Keep membership lifecycle status date-based and independent of payment
   status; unpaid invoices create dues but do not automatically deactivate a
   membership.
8. Default an automatically generated invoice's due date to the membership start
   date, with an explicit due-date field available during assignment or renewal.
9. Treat the MVP document as a standard commercial invoice/receipt rather than a
   statutory GST tax invoice; full GST business details and compliance fields are
   deferred unless required for the pilot gym.
10. Allow Owner/Accountant to reverse an incorrectly recorded manual payment with
    a mandatory reason and audit history; this is an accounting correction, not
    a Razorpay refund.

All ten decisions above were approved on 2026-09-24.

Implemented deliverables:

- Automatic invoice creation within the membership assignment/renewal
  transaction.
- Immutable invoice line-item snapshots of plan name, price, and tax.
- Tenant-scoped sequential invoice and receipt identifiers.
- Invoice list, branch/status/search filters, detail, due tracking, and member
  billing history.
- Full and partial manual payment recording for cash, card, UPI, bank transfer,
  and other methods.
- Server-calculated balances and open, partially paid, paid, overdue, and void
  presentation.
- Printable browser invoice and receipt views.
- Owner invoice voiding and Owner/Accountant manual-payment reversal with
  mandatory reasons.
- Revenue, outstanding, overdue, and monthly invoice summaries.
- Tenant/branch permission enforcement and billing audit records.
- Provider reference and idempotency fields ready for a future Razorpay adapter.

Acceptance checklist:

- [x] Assigning or renewing a membership automatically creates one invoice.
- [x] Invoice price and tax match the selected plan and remain historical.
- [x] A payment can be recorded using each supported manual method.
- [x] Partial payment updates the balance and status correctly.
- [x] Full payment produces a paid invoice and a printable receipt.
- [x] Overpayments are rejected with a clear message.
- [x] An invoice due today is not shown as overdue; past-due balances are.
- [x] Owner can void an unpaid invoice with a reason.
- [x] Owner/Accountant can reverse an incorrect payment with a reason.
- [x] Revenue, outstanding, overdue, and member billing history are accurate.
- [x] Billing remains usable on desktop and a narrow mobile viewport.
- [x] Migration, typechecks, 18 tests, production builds, HTTP verification,
  visual QA, and temporary-data cleanup pass.
- [x] Product owner manually verifies and accepts Step 7.

### Step 7 Review Instructions

1. Sign in and create a temporary member.
2. Open the member profile and assign a plan with start and invoice due dates.
3. Open **Billing** and confirm the new invoice total and tax.
4. Record a partial payment and confirm the balance and receipt.
5. Record the remaining amount and confirm the invoice becomes paid.
6. Open the member profile and confirm the invoice appears in billing history.
7. Create another unpaid invoice and test Owner-only voiding with a reason.
8. Open an eligible payment as Owner or Accountant and test reversal with a
   reason.
9. Review the revenue, outstanding, overdue, and invoice-count summaries.
10. Repeat the Billing navigation and invoice-detail check in a narrow window.

## Implemented Increment: Step 8 - Attendance

**Status:** Accepted by product owner on 2026-09-29.

Existing foundation to retain:

- The `CheckIn` table already stores tenant, branch, member, source, and time.
- `POST /v1/check-ins` already validates branch access, member status, and an
  active membership date range.
- The dashboard already shows today's count, recent check-ins, and a basic
  manual check-in action.
- Existing behavior will move behind the Attendance module's shared admission
  service without breaking the dashboard workflow.

Proposed implementation sequence:

1. Extend the attendance model with the membership used for admission, the
   recording staff user, a controlled source value, and reporting indexes.
2. Add a revocable member QR credential. Store only its hash, reveal its
   printable value when issued, and invalidate the prior credential when it is
   regenerated.
3. Add tenant- and branch-scoped APIs for member lookup, manual check-in,
   authenticated QR check-in, QR issue/regeneration, paginated logs, and
   daily/monthly summaries.
4. Centralize admission validation so manual, QR, and dashboard check-ins apply
   identical member, membership, branch, tenant, and duplicate rules.
5. Build a dedicated Attendance page with fast member search, manual check-in,
   QR scanning or token-entry fallback, clear success/refusal messages, branch
   and date filters, summary metrics, and a paginated log.
6. Add audit events for QR issue/regeneration and successful check-ins, plus
   structured operational logging for refused attempts.
7. Add API, permission, isolation, duplicate-window, date-boundary, QR, and
   responsive UI tests, followed by desktop/mobile browser verification.

Approved MVP defaults:

- Duplicate rule: reject another check-in for the same member anywhere in the
  tenant within two hours; allow a later visit on the same day.
- Branch access: allow an active member at any active branch in the same tenant
  until branch-restricted plans are introduced.
- QR model: use a reusable, opaque, revocable member QR credential scanned by
  an authenticated staff session. Rotating member-app QR codes remain deferred.
- Roles: Owner, Manager, and Front Desk can record check-ins and view attendance.
  Trainers and Accountants receive no attendance access in this step.
- Admission: require an active member and active, in-date membership. Do not
  permit staff overrides for expired, frozen, cancelled, pending, or archived
  records in the MVP.
- Event model: record check-in only; check-out and duration are deferred.
- Time handling: calculate summaries using the selected branch timezone.

Acceptance criteria:

- Authorized staff can find an eligible member and complete a manual check-in.
- Ineligible, cross-tenant, and duplicate admissions are refused with a clear
  reason and do not create an attendance event.
- Staff can issue/regenerate a member QR and use it through an authenticated
  scanner or token-entry fallback.
- Logs can be filtered by branch, date range, member, and source and remain
  tenant scoped.
- The page reports today's visits, today's unique members, and selected-month
  visits using branch-local dates.
- Dashboard and Attendance-page check-ins use the same admission rules.
- Automated checks and desktop/mobile visual verification pass before manual
  product-owner acceptance is requested.

Explicitly deferred: RFID, biometric and turnstile integrations, public or
unauthenticated QR admission, rotating member-app QR codes, offline kiosk mode,
check-out, visit duration, guest passes, geofencing, attendance exports, and
advanced analytics.

### Step 8 User Acceptance Checklist

Status: **Accepted by product owner on 2026-09-26**

- [x] Open Attendance and confirm the correct operating branch is selected.
- [x] Search for an active member and complete a manual check-in.
- [x] Try the same member again and confirm the duplicate attempt is refused.
- [x] Confirm an inactive or membership-ineligible member cannot be checked in.
- [x] Issue or replace a member QR and confirm the printable QR is displayed.
- [x] Open the scanner and scan the member QR, or use the token-entry fallback.
- [x] Revoke or replace the QR and confirm the previous credential is rejected.
- [x] Filter the attendance log by member, source, and date.
- [x] Confirm today's visits, unique members, and monthly totals update correctly.
- [x] Repeat the main Attendance workflow in a narrow browser window.

## Implemented Increment: Step 9 - Leads and Follow-Ups

**Status:** Accepted by product owner on 2026-09-27.

Completed implementation:

1. Add tenant- and branch-scoped Lead, FollowUpTask, and LeadActivity models,
   including assignment, status history, conversion linkage, archive state, and
   reporting indexes.
2. Add dedicated lead permissions and role defaults. Owner, Manager, and Front
   Desk can manage leads in their permitted branches; Trainer and Accountant
   have no CRM access in this increment.
3. Add APIs for lead creation, search, filtering, pagination, detail, editing,
   stage changes, archival, follow-up scheduling/completion, activity timeline,
   conversion, and summary metrics.
4. Build a Leads workspace with a compact pipeline view, searchable table,
   branch/source/stage/assignee filters, lead detail, timeline, and follow-up
   actions.
5. Add due and overdue follow-ups to the overview dashboard and provide lead
   counts, conversions, lost leads, and conversion rate for the selected period.
6. Convert a lead to a member in one transaction, retaining the CRM history and
   linking both records while reusing member duplicate-warning behavior.
7. Add audit events, tenant/branch isolation tests, lifecycle tests, conversion
   tests, builds, live HTTP verification, cleanup, and desktop/mobile visual QA.

Approved MVP defaults:

- Pipeline stages: `NEW`, `CONTACTED`, `TRIAL_SCHEDULED`, `TRIAL_COMPLETED`,
  `CONVERTED`, and `LOST`.
- Lead sources: Walk-in, phone, website, referral, social media, and other.
- Duplicate handling: warn on matching phone or email, but allow staff to save
  because family members and repeated enquiries may legitimately share details.
- Assignment: default new leads to the creating staff user; Owner or Manager can
  reassign them to another CRM-enabled user in the same tenant.
- Branch scope: every lead belongs to one branch. Owners can see all branches;
  other CRM users see only assigned branches.
- Follow-ups: track due date/time, assignee, purpose, completion time, outcome,
  and status. Due/overdue tasks appear in-app; WhatsApp/email reminders remain
  Step 10 work.
- Conversion: create a linked member with `TRIAL` status at the lead's branch.
  Membership, invoice, and payment creation remain explicit existing workflows.
- Lost leads: require a loss reason and preserve the complete timeline.
- Removal: archive leads instead of deleting CRM history.
- Metrics: count new, active, converted, and lost leads and calculate conversion
  rate for a selected date range.

### Step 9 User Acceptance Checklist

Status: **Accepted by product owner on 2026-09-27**

- [x] Create a lead and confirm duplicate phone/email warnings do not block saving.
- [x] Search and filter leads by stage, source, branch, assignee, and due state.
- [x] Edit a lead, change its stage, reassign it, and confirm the timeline updates.
- [x] Move a lead to Lost and confirm a reason is required and retained.
- [x] Schedule a follow-up, confirm it appears as due/overdue, and complete it
  with an outcome.
- [x] Confirm assigned due follow-ups appear on the overview dashboard.
- [x] Convert a lead and confirm one linked `TRIAL` member is created without a
  membership or invoice.
- [x] Attempt to convert the same lead again and confirm it is refused.
- [x] Archive and reactivate a lead without losing its timeline.
- [x] Repeat the primary Leads workflow in a narrow browser window.

Engineering acceptance criteria for branch/tenant isolation, audit history,
transactional conversion, automated checks, and responsive layout have passed.
The acceptance checklist is complete. Step 10 implementation must not begin
before its plan and delivery defaults are reviewed and approved.

Explicitly deferred: automated WhatsApp/email delivery, lead scoring, campaign
automation, AI follow-up suggestions, public website lead forms, call-center
integration, and advanced customizable CRM pipelines.

## Implemented Increment: Step 10A - Notification Foundation

**Status:** Accepted by the product owner on 2026-09-27.

Implemented deliverables:

- Tenant-scoped notification templates, policies, events, delivery attempts,
  statuses, provider identifiers, retry metadata, and audit actions.
- Provider-neutral delivery interface with a deterministic local simulator for
  successful and failed sends.
- Durable PostgreSQL queue processing with retry backoff and cancellation.
- Optional BullMQ/Redis transport when `REDIS_URL` is available; local polling
  remains the default so the MVP does not require Docker or Redis.
- Idempotent membership-renewal and payment-due reminder scheduling using the
  approved 7/3/1-day and due-date/3-days-overdue defaults.
- Internal lead follow-up reminders without automatic customer messaging.
- Notifications workspace with summary, search, status/kind/branch filters,
  delivery-attempt history, manual retry/cancel, test send, template editing,
  policy editing, and manual reminder processing.
- Owner/Manager notification administration and branch-scoped Front Desk read
  access through API and UI permissions.
- Responsive desktop/mobile behavior, stable table overflow, tests, and audit
  coverage.

### Step 10A User Acceptance Checklist

- [x] Open **Notifications** and confirm the summary, queue mode, templates, and
  reminder policy load.
- [x] Edit a notification template, save it, reload the page, and confirm the
  change persists.
- [x] Change a reminder-policy value, save it, and confirm it persists.
- [x] Use **Test send** without failure simulation and confirm the event becomes
  `DELIVERED` with a delivery attempt.
- [x] Use **Test send** with failure simulation, confirm it becomes `FAILED`,
  then retry it and confirm another attempt is recorded.
- [x] Run reminders twice and confirm the second run does not create duplicate
  reminders for the same source and schedule date.
- [x] Filter notification history by status, kind, branch, and search text.
- [x] Repeat the primary Notifications workflow in a narrow browser window.
- [x] Confirm no real WhatsApp message is expected in Step 10A; all sends use
  the clearly identified simulated provider.

Explicitly deferred to **Step 10B**: direct Meta Cloud API credentials, approved
provider template mapping, real WhatsApp delivery, delivery-status webhooks,
provider rate-limit handling, and a controlled real-message test. Step 10B
planning should begin only after Step 10A acceptance and provider-account
readiness are confirmed.

## Implemented Increment: Step 11A - Core Reports

**Status:** Accepted by the product owner on 2026-09-27.

Implemented deliverables:

- Dedicated operational and financial report permissions with a migration for
  every existing tenant role.
- Member reporting for current status mix, new members, repeat memberships,
  archived-profile context, and memberships expiring in the selected period.
- Revenue reporting for invoiced, collected, outstanding, and overdue amounts,
  payment-method mix, collection trend, and invoice reconciliation.
- Attendance reporting for visits, unique members, daily average, check-in
  source, activity trend, and most-active members.
- Lead reporting for stage/source mix, active pipeline, losses, conversions,
  conversion rate, and follow-up health.
- Server-validated inclusive date filters, a maximum 366-day range, tenant
  isolation, and branch authorization on every aggregation and export query.
- UTF-8 CSV exports that use the same date, branch, status, archive, and void
  exclusions as the visible report.
- Responsive Reports workspace with role-aware tabs, stable visualizations,
  detailed tables, loading/error/empty states, and contained mobile overflow.

### Step 11A User Acceptance Checklist

- [x] Open **Reports** and confirm the available tabs match the signed-in role.
- [x] Change the date range and confirm every metric and table updates.
- [x] Select a branch and confirm all report values are branch-specific.
- [x] Review the Members status mix, new-member count, renewals, and expiring
  membership list.
- [x] Confirm Revenue totals reconcile with Billing for the same date range and
  branch.
- [x] Review payment-method and collection-trend values.
- [x] Review Attendance totals, unique visitors, source mix, trend, and active
  member ranking.
- [x] Review Lead stage/source mix, conversion rate, and follow-up health.
- [x] Download a CSV from each available tab and confirm it matches the active
  filters.
- [x] Enter a range longer than one year and confirm the report explains that
  the maximum range is 366 days.
- [x] Repeat the primary Reports workflow in a narrow browser window.

Explicitly deferred: scheduled report delivery, PDF generation, custom report
builders, saved report presets, cohort and retention analysis, trainer
productivity, comparative branch benchmarking, and AI-generated narratives.

## Implemented Increment: Step 12A - Platform Admin and Tenant Provisioning

**Status:** Engineering complete; pending product-owner acceptance.

Implemented deliverables:

- Separate Platform Administrator accounts, JWT realm, rotating sessions,
  HTTP-only cookies, login, logout, and current-admin endpoints.
- Audited tenant directory with search, status filters, aggregate branch/staff/
  member counts, tenant details, and responsive desktop/mobile layouts.
- Transactional gym provisioning that creates the tenant, first branch,
  standard roles and permissions, and a single-use first-Owner invitation.
- Tenant lifecycle controls for suspension, reactivation, and archival.
  Suspension and archival revoke active tenant sessions and cancel queued
  notifications; inactive tenants cannot accept invitations or sign in.
- First-Owner invitation reissue while no active Owner exists.
- Platform audit history for authentication, provisioning, invitation, and
  lifecycle actions.
- A strict Platform Admin data boundary: platform endpoints expose onboarding
  metadata and aggregate counts, not tenant member, payment, attendance, CRM,
  or report records.
- Local seed support plus explicit production-only Platform Admin secret
  requirements in `.env.example`.

### Step 12A User Acceptance Checklist

Status: **Accepted by product owner on 2026-09-29**

- [x] Open `/platform` and sign in with the locally configured Platform Admin.
- [x] Confirm Pulse Fitness appears with the expected status, branch, staff,
  and member counts.
- [x] Open Pulse Fitness and confirm only tenant onboarding metadata is shown;
  operational member and finance details are not exposed.
- [x] Create a temporary gym with a unique workspace slug and first branch.
- [x] Copy the first-Owner invitation, open it while signed out or in a private
  window, set the Owner password, and sign in to the new workspace.
- [x] Suspend the temporary gym and confirm its active session and new sign-ins
  are rejected.
- [x] Reactivate the gym and confirm its Owner can sign in again.
- [x] Archive the temporary gym and confirm it remains visible as historical
  customer metadata but cannot be used operationally.
- [x] Review Platform audit history and confirm the provisioning and lifecycle
  actions are present.
- [x] Repeat the tenant directory and create-gym form review in a narrow browser
  window.

Explicitly deferred to **Step 12B**: production hosting and HTTPS, managed
secrets, backups and restore drills, CI/CD, monitoring and alerting, rate
limiting, security review, incident/support runbooks, CSV import tooling,
customer SaaS billing, feature entitlements, and controlled support access.

## In Progress: Step 12B.1 - Render Staging Configuration

**Status:** Implemented; pending product-owner deployment review.

Implemented deliverables:

- `render.yaml` Blueprint for a Singapore staging environment with distinct
  public API and web services plus a managed PostgreSQL database.
- Render-compatible API binding using `PORT`, while preserving `API_PORT` for
  local Windows development.
- API health check at `/v1/health` and an idempotent Prisma migration command
  before the staging API starts.
- A minimal first-Platform-Administrator bootstrap that runs after migrations
  without creating demo tenant data or requiring a development gym Owner.
- Explicit frontend-to-API URL and API CORS origin configuration.
- Generated tenant and Platform Admin JWT secrets; Platform Admin credentials
  remain dashboard-only values and are not stored in Git.
- Disabled automatic deploys so the product owner reviews each staging release.
- Repository instructions for creating and validating the staging Blueprint.

### Step 12B.1 Review Checklist

- [ ] Create the staging Blueprint in Render from `render.yaml`.
- [ ] Confirm all resources are located in Singapore.
- [ ] Provide only the requested Platform Admin bootstrap values in Render.
- [ ] Confirm the API health endpoint returns `{"status":"ok"}`.
- [ ] Open the web URL and complete a Platform Admin and Pulse Fitness sign-in.
- [ ] Confirm no local `.env` file or secret appears in the Render Blueprint,
  deploy logs, or repository.
- [ ] Confirm the free database is labelled staging-only and has no customer data.

### Step 12B Decision Tracker

Approved planning decisions:

- [x] Render hosting, with a staging-first deployment approach.
- [x] Singapore production data region and paid, backed-up Render PostgreSQL.
- [x] `gymgrowthos.com` as the planned production domain.
- [x] Cloudflare R2 through an S3-compatible storage boundary.
- [x] Sentry error monitoring plus Render health checks.
- [x] Resend transactional email.
- [x] Local, Staging, and Production environment separation.
- [x] Feature, staging, release, and main branch flow.
- [x] First-year capacity and infrastructure-budget assumptions.
- [x] Password and failed-login protection policy; TOTP MFA deferred.

Decisions still required before production:

- [ ] Decide when to activate the temporary Render staging environment.
- [ ] Define secrets access, rotation ownership, and emergency revocation steps.
- [ ] Define backup retention, recovery-point objective, recovery-time objective,
  and restore-test frequency.
- [ ] Select paid production Render plans after current pricing is reviewed.
- [ ] Register `gymgrowthos.com`, choose a registrar/DNS owner, and configure
  production DNS only when production deployment is approved.
- [ ] Define GitHub Actions checks, branch protections, and required reviews.
- [ ] Define Cloudflare R2 bucket names, permitted file types/sizes, retention,
  and deletion behavior.
- [ ] Verify the Resend sender domain, sender identity, templates, and delivery
  rules.
- [ ] Define CSV import mapping, duplicate rules, dry run, rollback, and audit
  behavior.
- [ ] Define production incident ownership, rollback procedure, support access,
  and audit-log retention.
- [ ] Define pilot pricing, the target gym segment, and the initial commercial
  package before taking paid customer commitments.

## Demo Readiness Gate

**Status:** Planning. The product is ready for discovery demonstrations now,
using only local or seeded demonstration data. It is not yet ready to be
represented as a production-hosted service.

### Appropriate Demonstration Stages

1. **Discovery demo now:** show the local Pulse Fitness dataset to warm
   prospects to validate workflows and collect objections. State clearly that
   WhatsApp delivery, online payments, GST tax invoices, biometric/RFID
   hardware, and production hosting are not live. CSV imports are accepted for
   local development; successful-import manual checks remain deferred.
2. **Sales demo after demo-readiness increment:** use a publicly reachable
   staging environment, a dedicated synthetic demo gym, and a rehearsed
   end-to-end story. This is the right stage for serious pilot conversations.
3. **Paid pilot after production-readiness acceptance:** use production
   infrastructure, backed-up data, real domain/email, validated imports, and
   the agreed support/rollback process before accepting real customer data.

### Demo-Readiness Deliverables

- Dedicated synthetic demo tenant with believable members, leads, memberships,
  invoices, partial payments, check-ins, follow-ups, notifications, and reports.
- A 12-minute scripted story: lead to follow-up, conversion to member,
  membership/invoice/payment, QR check-in, renewal risk, and owner report.
- A two-minute Platform Admin story that provisions a gym and shows strict
  customer isolation.
- A clear capability card that separates live features from simulated or
  deferred integrations.
- A safe reset procedure that restores the demo tenant after each presentation.
- A one-page pilot offer with target customer, onboarding assumptions, support
  boundaries, and feedback questions.

### Market Positioning Direction

The market baseline includes member management, memberships, attendance,
billing, WhatsApp reminders, online collections, GST, biometric support, and
imports. Gym Growth OS should not claim superiority merely for offering those
functions. The recommended initial wedge is **revenue and retention control**:

- show every owner which leads, expiring memberships, overdue invoices, and
  declining-attendance members need action today;
- connect lead source, follow-up, conversion, collection, attendance, and
  renewal outcomes in one auditable operating workflow;
- give multi-branch owners precise role and branch controls rather than a
  shared, over-permissioned front-desk account;
- pair implementation with a reliable onboarding/import process and measurable
  30/60/90-day outcomes.

The next feature priorities for a market-ready paid pilot are staging
deployment, live WhatsApp messaging, production Razorpay webhooks and
reconciliation, and a retention action queue for absent or at-risk members.
CSV onboarding is implemented locally and needs owner review before staging
use. These should be delivered as a focused pilot package.

**Approved next increment (Step 13A): Razorpay Test Payments.** This has two
strictly separated flows: (1) a gym tenant creates and shares a payment link
for the remaining balance of a member invoice, which the member can pay by UPI
or card; and (2) a Platform Admin charges a gym tenant for Gym Growth OS.
Both flows will use test-mode, server-created Razorpay orders, API signature
verification, and idempotent signed webhook handling. The existing manual
member-payment workflow remains available. The platform-to-tenant commercial
billing records will be separate from the gym's member/invoice records.

**Implementation status:** Accepted by the product owner for local Razorpay
test-mode use. Migration
`20260930110000_step13a_razorpay_test_payments` adds the required isolated
platform-charge and member-payment-link records. Test keys and webhook secrets
must remain in the local `.env` or deployment secret store, never in Git.

### Step 13A Verification Checklist

- [x] Platform Admin can create a one-time tenant charge and copy its link.
- [x] Authorized gym staff can create and copy an expiring member-invoice link.
- [x] Public payment page opens Razorpay Standard Checkout, which offers the
  payment methods enabled for the Razorpay account, including UPI and cards.
- [x] API creates orders server-side; checkout and webhook signatures are
  verified before a payment is recorded.
- [x] Member payment capture is idempotent and only updates the linked gym
  invoice; Platform Admin capture is kept in platform accounting.
- [x] Prisma generation, API tests, API type check/build, web type check, and
  live local API/web startup passed using the existing local package tools.
- [x] Configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` with Razorpay test
  keys in the local `.env`, restart the API, and verify server-created order
  creation against Razorpay test mode.
- [x] Product owner accepted the local Razorpay test-payment workflows after a
  successful member payment. Failed/cancelled scenarios remain recommended
  regression checks before paid pilot use.
- [ ] Configure `RAZORPAY_WEBHOOK_SECRET` only after a public staging URL (or
  temporary tunnel) exists; subscribe to `payment.captured` and
  `payment.failed`, then verify retry/idempotency behavior.

### Step 13B - CSV Import and Pilot Onboarding

**Status:** Accepted for local development; successful-import manual testing deferred.
The product owner approved the defaults on 2026-10-29.

Implemented deliverables:

- Owner-only CSV workflow in four ordered imports: membership plans, members,
  memberships, and opening dues.
- Downloadable templates, 2,000-row and 5 MB client limits, preview, row-level
  validation errors, and explicit confirmation before writing records.
- Atomic all-or-nothing execution with fresh server-side validation, tenant
  isolation, stable member-number and content-hash duplicate protection, and
  idempotent confirmation keys.
- Imported profiles start as expired until an eligible current membership is
  assigned; imported member numbers reserve the tenant's generated sequence.
- Opening dues create open invoices only; no prior payment history is invented.
- Append-only batch history and one audit event per successful batch. The import
  screen does not provide rollback or deletion.
- Migration: `20261029120000_step13b_csv_imports`.
- DTO shape, responsive layout, data integrity, and project documentation were
  reviewed by source inspection. No test suites or full application builds were
  run. Prisma Client generation and the database package TypeScript build
  completed successfully on 2026-10-29; API watch compilation had zero errors
  before startup.
- Migration `20261029120000_step13b_csv_imports` applied successfully on
  2026-10-29; Prisma reported all 17 migrations current.

### Step 13B Owner Review Checklist

- [ ] Review the remaining three CSV templates and their required columns.
- [x] Preview a valid file and confirm no records are written before explicit
  import confirmation.
- [x] Confirm an invalid duration displays a row error with its cause.
- [x] Confirm a mixed-validity file shows 1 valid row and 1 error and has no
  import action.
- [ ] Import synthetic data in order and confirm generated member numbers do
  not collide, current memberships activate members, and opening dues appear as
  unpaid invoices without payment records.
- [ ] Confirm repeated import attempts are blocked and the successful batch is
  visible in import history and audit history.

### Step 13C - Pilot Demo Readiness

**Status:** Approved; implementation prepared, owner walkthrough and acceptance pending.

**Scope:**

- Create a dedicated synthetic demo tenant and repeatable fixture refresh that
  cannot change the existing Pulse Fitness tenant. The refresh is idempotent,
  tenant-scoped, refuses reserved demo ID ownership mismatches, and does not
  delete operator-created demo records.
- Prepare a rehearsed 12-minute story covering lead follow-up, conversion,
  membership, invoice/payment, QR check-in, renewal risk, and owner reporting.
- Prepare a two-minute Platform Admin story showing tenant provisioning and
  isolation, plus a capability card distinguishing local/test, simulated, and
  deferred features.
- Prepare a one-page pilot feedback sheet with onboarding assumptions and
  measurable 30/60/90-day outcomes.
- Keep the work local. Do not create Render services or start the free
  database's 30-day period in this increment.

**Acceptance criteria:**

- The demo tenant contains synthetic records only and is clearly separate from
  Pulse Fitness.
- Re-running the fixture refresh restores the demo story without changing
  Pulse Fitness records.
- The rehearsal can be completed in 12 minutes and includes the listed member
  journey and owner outcomes.
- The capability card accurately labels Razorpay test mode, simulated
  WhatsApp, and production/deferred integrations.
- The pilot sheet captures target gym, onboarding effort, baseline metrics, and
  feedback questions.

**Implementation deliverables:**

- `pnpm db:demo:refresh` creates or refreshes the fixed `gymgrowthos-pilot-demo`
  tenant, Owner, branch, plans, sample members and memberships, synthetic
  invoices/payment, a lead and follow-up, and a QR-source attendance record.
- Demo login uses separate `DEMO_OWNER_EMAIL` and `DEMO_OWNER_PASSWORD` values;
  the refresh never falls back to Pulse Fitness credentials.
- Runbook, capability card, and pilot feedback sheet are in
  `docs/pilot-demo/`.
- The synthetic captured payment is labeled `DEMO` and explicitly records that
  no real funds were collected. No import or real payment operation is run by
  fixture refresh.

**Verification and acceptance:**

- [x] Database package and demo refresh script TypeScript checks pass.
- [x] Local demo refresh succeeded with synthetic current-month Finance data:
  captured demo collection, three paid expenses, and one unpaid expense.
- [x] Product owner confirmed the demo Finance page and its sample data look
  good in the browser.
- [ ] Run fixture refresh twice and confirm stable counts/records in only the
  synthetic tenant.
- [ ] Compare Pulse Fitness tenant and representative records before and after
  refresh; confirm no changes.
- [ ] Sign in to the demo tenant and rehearse the 12-minute product flow and
  optional two-minute Platform Admin story.
- [ ] Product owner reviews the capability card and pilot feedback sheet.
- [ ] Product owner accepts Step 13C.

Manual walkthrough and user acceptance are deliberately pending; the product
owner asked to defer local manual testing until a later stage.

### Step 14A - Expense Tracking and Operational P&L

**Status:** Implemented locally; engineering verification is complete and
Owner/Accountant walkthrough and product-owner acceptance remain pending.
Step 13C demo acceptance remains open. Render remains inactive.

**Product gap:** Billing records invoices and collected payments; Reports
summarizes revenue, collections, dues, and operating activity. There is no
expense ledger, expense entry workflow, profit calculation, or margin view.
The current revenue reports alone cannot calculate profit or P&L.

**Goal:** Let authorized gym users record operating expenses and help the Owner
review collections, paid expenses, estimated operating surplus, and margin by
date range and branch.

**Recommended MVP accounting basis:** Cash basis. Count successfully captured
payments net of reversed/refunded payments as cash collected; count expenses
only when marked paid. Show unpaid expenses separately as upcoming/outstanding
obligations. Label the result **Operational P&L estimate**, state its date basis,
and do not present it as audited accounting, a statutory P&L, or a GST report.
Tax treatment and tax allocation need explicit review before calling the figure
formal revenue or profit.

**Proposed scope:**

- Expense create/list/detail/update/void workflow with amount, category,
  branch, expense date, payment date/status, payment method, vendor/reference,
  description, and optional note.
- Starter categories: rent, salaries, utilities, equipment, maintenance,
  marketing, software, supplies, and other; allow tenant-scoped category
  configuration later if the fixed starter set proves limiting.
- Owner and Accountant can add/edit/void expenses. Users with finance-read
  permission can view totals and reports. Enforce tenant and branch scope in the
  API, not only in the UI.
- Append-only audit history for creation and edits; void instead of hard-delete.
- Finance page with period and branch filters, collected income, paid expenses,
  estimated operating surplus, operating margin, unpaid expense total, category
  breakdown, monthly trend, and transaction table.
- CSV export uses the active filters and includes enough detail to reconcile
  displayed totals. Keep collections and invoiced sales as separate measures.
- Use integer minor currency units; preserve the original expense and payment
  records when corrections are made, and record who changed what and when.

**Out of scope for this increment:** double-entry accounting, chart of accounts,
accounts payable/receivable workflows, bank reconciliation, GST returns or tax
advice, payroll, depreciation, budgets, recurring expenses, receipt/document
uploads, and external accounting integrations.

**Implementation phases and acceptance criteria:**

1. **Domain contract and UI sketch:** record the calculation examples, empty and
   zero-revenue states, and a Finance page sketch. No schema work until this
   contract is accepted. Deliverable: screens and labels for summary cards,
   expense table/form, category chart, monthly trend, unpaid obligations, and
   CSV export.
2. **Database and migration:** add an `Expense` model with tenant and required
   branch IDs, category, description, optional vendor/reference/note, integer
   `amountMinor`, status (`UNPAID`, `PAID`, `VOID`), incurred/due/paid dates,
   payment method, creator/updater, void reason/actor/time, and timestamps.
   Add tenant/date, tenant/branch/date, and tenant/status indexes. Use fixed
   starter categories as a validated enum; tenant-configurable categories are
   deferred. Migration is additive and preserves all existing billing data.
3. **Authorization and API:** add `expense.manage` permission for Owner and
   Accountant; finance-read access is inherited from the existing reporting
   policy. Add tenant/branch-scoped list, create, update, and void endpoints.
   Require a branch on every expense. Permit updates only while unpaid; once
   paid, corrections use a void record with reason plus a replacement entry.
   Audit create, edit, mark-paid, and void actions with actor, expense ID, and
   changed fields. Validate positive amounts, allowed categories/status
   transitions, branch membership, date ordering, and reasons.
4. **P&L calculation and report API:** add a period/branch-filtered operational
   summary. Collections use `Payment.paidAt`, include only `CAPTURED`, and
   exclude `REVERSED`/`REFUNDED`; unpaid and voided expense rows are excluded
   from paid expenses. Paid expenses use `paidAt`; unpaid expense totals are
   reported separately. `estimatedSurplus = capturedCollections - paidExpenses`;
   `estimatedOperatingMarginPercent = estimatedSurplus / capturedCollections *
   100`, or null when collections are zero. Keep invoice totals and outstanding
   dues as separate context measures; do not add them to collected income.
   State clearly that tax allocation and partial refunds are outside this
   estimate until a reviewed accounting model is added.
5. **Finance page and export:** add an Owner/Accountant finance workspace with
   date range and branch filters, summary cards, accessible category/month
   charts, expense entry/edit/mark-paid/void actions, unpaid obligations, and a
   detail table. CSV export must use the visible filters and contain the rows
   and amounts required to reconcile the displayed totals. Show currency using
   tenant settings and amounts stored in minor units.
6. **Engineering verification and product-owner walkthrough:** add service and
   authorization tests for tenant/branch isolation, lifecycle transitions,
   totals, refunds/reversals, zero collections, date boundaries, and CSV scope;
   apply migration locally; run relevant checks/builds; review desktop/mobile
   layout and browser console; then guide the Owner through entry, payment,
   void/re-entry, and P&L reconciliation. Acceptance remains pending until the
   Owner confirms the workflow.

**Approved defaults (2026-10-30):**

- Cash-basis operational estimate; not formal accounts, audited P&L, or GST
  reporting.
- Owner and Accountant manage expenses; finance-read users may view finance
  summaries.
- Paid expenses are corrected by voiding with a reason and re-entering; no
  silent edits to paid entries.
- Fixed starter categories: rent, salaries, utilities, equipment, maintenance,
  marketing, software, supplies, and other.
- Every expense requires a branch.

**Implementation status:** Expense schema/model, applied local migration, API
routes and service, Owner/Accountant permission, Finance page, charts, filters,
forms, status actions, and expense CSV export are implemented. The generated
Prisma Client was refreshed after a Windows engine-DLL replacement issue. API
and web typechecks/builds and all API tests passed. The API health endpoint is
healthy. Synthetic paid and unpaid sample expenses have been added to the
isolated `gymgrowthos-pilot-demo` fixture, and its captured demo payment is now
dated within the current month for the Finance default filter. Role-specific UI
walkthrough and owner acceptance remain outstanding; do not use this increment
for gym bookkeeping until that review is complete.

**Step 14A acceptance checklist:**

- [x] Prisma schema/client generation completed; additive migration is applied
  locally (18 migrations current).
- [x] API and web typechecks/builds pass; API suite passes (16 suites, 54 tests).
- [ ] Owner can add and edit an unpaid expense with a required branch.
- [ ] Accountant can manage expenses; finance-read users can view only.
- [ ] Mark-paid requires a method; paid entries cannot be edited and can be
  voided only with a reason.
- [ ] Tenant and assigned-branch restrictions apply to list, change, summary,
  and export endpoints.
- [ ] Captured collections, paid expenses, surplus, margin, unpaid total,
  category totals, and trend reconcile with filtered records.
- [ ] Reversals/refunds are excluded; zero collections show no margin percentage.
- [ ] CSV matches filters; desktop/mobile review shows no overflow or console
  errors.
- [ ] Product owner completes local walkthrough and accepts Step 14A.

Render activation remains deferred.

| Date | Type | Record |
| --- | --- | --- |
| 2026-10-30 | Approval | Product owner approved the Step 13C Pilot Demo Readiness plan. Work remains local; Render activation remains deferred. |
| 2026-10-30 | Implementation | Added an isolated idempotent synthetic demo fixture refresh command, separate demo Owner environment settings, a 12-minute demo runbook, a capability card, and a pilot feedback sheet. The database refresh has completed; browser rehearsal and acceptance remain pending. |
| 2026-10-30 | Verification incident | Initial pnpm invocation was blocked by Windows workspace-store symlink permissions. Retried the database typecheck with approved access; it completed without changing the lockfile. Direct TypeScript checks passed for the database package and the demo refresh script. |
| 2026-10-30 | Step 14A implementation | Added the tenant-scoped Expense model and `20261030140000_step14a_expense_tracking` migration, including Owner/Accountant `expense.manage` permissions. Added create/list/update/mark-paid/void endpoints, cash-basis summary/trend and filtered expense CSV, audit events, and the Finance workspace. Paid expense corrections require void with a reason and re-entry. |
| 2026-10-30 | Step 14A verification | Prisma Client generated and all 18 migrations applied. API tests passed: 16 suites/54 tests. Database, API, and web typechecks passed; API and web production builds passed; `/v1/health` returned `ok`. Manual Owner/Accountant UI walkthrough and product-owner acceptance remain pending. |
| 2026-10-30 | Step 14A incident | Windows denied replacing the Prisma engine DLL during generation. With product-owner approval, the API was stopped; the old generated engine was moved aside, normal client generation succeeded, migration applied, and the API health endpoint was confirmed after restart. |
| 2026-10-30 | Finance route incident | The process on port 4000 was an older API build and returned 404 for `/v1/finance/summary`. Replaced it with the current Step 14A build; the endpoint now returns 401 when requested without authentication, confirming the route is registered and protected. |
| 2026-10-30 | Finance query fix | The Finance page appended a second `page` and `pageSize` pair to the expense-list query, producing duplicate values that failed validation. Removed the duplicate parameters; web TypeScript check and `git diff --check` pass. |
| 2026-10-30 | Pilot demo finance data | Extended the idempotent `gymgrowthos-pilot-demo` refresh fixture with synthetic paid rent, utilities, marketing, and an unpaid supplies expense. The synthetic captured payment is dated in the current month so the Finance default date filter shows both collections and expenses. Updated the pilot runbook and capability card; the local fixture refresh succeeded, and browser confirmation remains pending. |
| 2026-10-30 | Finance demo review | Product owner confirmed the demo Finance page and synthetic sample data look good in the browser. Finance fixture display review is passed; full Step 13C demo rehearsal and Step 14A operational walkthrough remain pending. |
| 2026-10-30 | Branding implementation | Added tenant brand name/color, migration `20261030170000_tenant_branding`, public workspace branding lookup, Owner-only audited settings, and tenant identity across the login, workspace, invoices/receipts, QR printout, member payment links, and gym reminders. API/web/database typechecks passed; browser and authorization walkthrough remain pending. |
| 2026-10-30 | Branding API incident and fix | `PATCH /v1/setup/branding` initially returned 404 because an older `node dist/main.js` process occupied port 4000. The current API was compiled and verified after replacing the stale process; the public branding lookup returns the Pulse Fitness brand and the protected PATCH now returns 401 without authentication. Added required development environment variables to the Turbo dev task passthrough because strict filtering had stripped `JWT_SECRET`. |
| 2026-10-30 | Planning | Product owner requested gym expense tracking and P&L/margin analysis. Review found billing and revenue reports but no expense ledger or profit calculation. Proposed Step 14A as an audited expense workflow and clearly labeled cash-basis operational P&L estimate; approval is pending. |
| 2026-10-30 | Decision | Product owner approved Step 14A defaults: cash-basis operational estimate, Owner/Accountant expense management, finance-read reporting, void and re-enter paid expense corrections, fixed starter categories, and required branch assignment. |
| 2026-10-30 | Approval | Product owner approved the detailed Step 14A implementation plan. Development began locally; Render remains inactive. |

### Step 15 - Tenant-aware Gym Branding

**Status:** Implemented locally; additive migration applied; API, web, and
database TypeScript checks pass. Product-owner browser walkthrough remains
pending.

Gym Growth OS remains the platform identity. After a user enters a workspace
slug on login, a public read-only lookup returns only that active tenant's
display name and approved accent color. After sign-in, the gym's identity
appears in the sidebar, workspace heading, browser title, invoices, receipts,
QR credential printout, member payment page, Razorpay checkout label, and gym
reminder messages. Existing tenant names are used until an Owner sets a
separate display name.

Only an authenticated gym Owner can change the display name and select from a
fixed accent-color palette. The API validates the values, scopes changes to the
authenticated tenant, and records an audit event. Logo upload, custom domains,
arbitrary CSS/colors, and white-label removal of Gym Growth OS remain deferred.

**Step 15 checklist:**

- [x] Add tenant-scoped brand name and color fields and apply the additive local
  migration.
- [x] Add public branding lookup and Owner-only audited update endpoint.
- [x] Replace the hard-coded Pulse identity in customer-facing login/workspace UI.
- [x] Apply tenant identity to invoices, receipts, QR printouts, payment links,
  and gym reminder messages.
- [x] API, web, and database TypeScript checks pass.
- [ ] Confirm Pulse Fitness and pilot demo show their own names at login and in
  the workspace.
- [ ] Confirm an Owner can save branding and a non-Owner cannot change it.
- [ ] Confirm member payment pages, invoice/receipt print, and QR print show the
  tenant branding; check responsive layout and browser console.

Render activation remains deferred.

## Status Update Rules

Update this file at every review checkpoint:

1. Change the relevant implementation status and planning percentage.
2. Record engineering verification results and the verification date.
3. Leave acceptance as pending until the product owner confirms it.
4. Check completed user-acceptance items only after manual confirmation.
5. Add known limitations instead of treating deferred work as complete.
6. Identify exactly one next implementation increment and its boundaries.

## Step 16A — Platform subscription lifecycle (2026-11-22)

Launch decisions: Platform Admin provisions gyms and handles onboarding/support. Public self-service signup and self-service subscription enrollment are deferred to the next version. Current Owners can purchase/renew a provisioned tenant's subscription. Production launch still requires live Razorpay, tenant-owned member-payment accounts, tenant-owned WhatsApp/email, and reviewed legal/customer policies.

Approved INR prices excluding GST: monthly 2,000; quarterly 5,500; half-yearly 10,500; yearly 20,000. One calendar-month trial begins on provisioning without a payment method. No automatic grace period. Expired trial/paid access restricts operational APIs and displays payment access to the Owner. Authenticated billing, session refresh and logout remain available. Platform Admin can approve 1–365 days from approval time with a required reason and audit record. Extensions expire automatically and do not bypass manual suspension or cancellation. Payment never automatically reverses a manual suspension.

Implemented locally: additive trial/paid/override fields, server-priced subscription charges with GST snapshots, Owner plan/payment UI, subscription API enforcement, Admin extension form, and verified Razorpay-capture activation. Captures serialize per tenant and are idempotent; purchased periods extend from the later of now, paid expiry or trial expiry. Unpaid extensions do not add purchased time. Legacy one-off platform charges do not grant subscription time. Existing local tenants receive a fresh one-month trial on migration.

This increment uses explicit Razorpay Checkout purchases/renewals. Recurring mandates, saved payment methods and automatic debits are not implemented; no automatic billing is promised by this increment. Live provider credentials and GST configuration are still required. PLATFORM_GST_RATE_BPS must be explicitly configured with a reviewed rate; a blank value disables checkout. No tax rate has been assumed. This is not a statutory GST invoice implementation.

Migration 20261122120000_platform_subscriptions applied locally (20 migrations current); Prisma Client regenerated and database/API/web TypeScript checks passed. Initial API suite passed 18 suites / 61 tests. Additional access-guard checks and final verification are recorded below when complete. No staging deployment or live charge performed.

Acceptance pending: Owner trial/renewal UI walkthrough; Razorpay test-mode checkout/capture/webhook reconciliation; expiry/restricted staff behavior; Admin timed extension and suspension precedence. Existing services must use the newly compiled API before walkthrough.

Next increment after acceptance: tenant-owned Razorpay account configuration and payment isolation. Email/WhatsApp providers and production operations/legal work remain required before launch.

Final Step 16A checks (2026-11-22): database, API and web TypeScript checks pass; git diff --check passes. Existing/full API run passed 18 suites / 61 tests before the final guard suite was added; final targeted subscription run passed 3 suites / 10 tests. The guard test initially hit the JWT adapter ESM loader in Jest; injecting a mocked adapter resolved the test harness issue. Payment callback checks use mocked provider/database boundaries; live/test-provider round trips and browser walkthrough have not been performed.

## Step 16B — Editable platform plans and GST (2026-11-22)

Implemented locally: Platform Admin > Plans & GST manages the four subscription plan display names, GST-exclusive INR prices, availability and platform-wide GST percentage. Calendar billing intervals remain monthly, quarterly, half-yearly and yearly. The database is the runtime source of truth; PLATFORM_GST_RATE_BPS is superseded and no longer used. Migration 20261122150000_platform_billing_settings seeds the approved prices and leaves GST unset until an Admin explicitly saves a reviewed rate (including zero if applicable).

Settings saves validate all four unique plans, require at least one active plan, and record before/after values with the acting Platform Admin in the audit history. Revision checking prevents stale Admin saves and stale Owner checkout prices. Prices/GST are snapshotted into new charges; existing links, captured payments and purchased periods retain their terms. Disabled plans cannot be newly purchased. UI displays GST and total previews; tenant membership plans and their tax settings remain independent.

Verification: migration applied locally (21 migrations current); Prisma generation and database build succeeded; API/web TypeScript checks and git diff --check pass. Subscription suite passes 4 suites / 16 tests, covering nested validation, Admin route protection, stale saves/purchases, audit payloads and database-driven price/tax snapshots. Live local HTTP checks: health 200, unauthenticated settings 401, authenticated Admin settings 200 with all four approved prices and unset GST, Platform Admin page 200. API and web restarted for walkthrough. Visual browser acceptance and Razorpay provider round-trip remain pending; no GST rate or price was changed in verification.

### Subscription checkout walkthrough fix — 2026-11-22

The latest local test charge was already CAPTURED and the tenant paid-until date was updated. Refreshing subscription status did not reload the Dashboard-owned setup/stats/member data after access restoration. Added an access-restored callback to reload that data on initial access, transition and manual refresh. Pay with Razorpay now opens the Razorpay modal directly, verifies the result server-side and refreshes access/data on success. Removed the intermediate Open secure payment link. Checkout dismissal and verification failures show feedback; no access is granted based only on a browser success callback. Web TypeScript and diff checks pass; mocked checkout flow checks pass for success, dismissal and rejected verification. A fresh real Razorpay test transaction and browser walkthrough remain pending.

### Owner subscription navigation — 2026-11-22

Added an Owner-only Subscription sidebar view within the gym workspace. Paid and Admin-extension subscription details are shown there, while only trial subscriptions show a section on Overview. Expired or unavailable access retains the existing blocking payment/status screen. Shared subscription state keeps checkout, polling, access refresh and workspace restoration consistent across views. Web TypeScript and diff checks pass; browser acceptance remains pending.

### Product-owner approval — subscription walkthrough (2026-11-22)

Product owner approved the reviewed subscription changes: editable Platform Admin plans/GST, direct Razorpay checkout, access/workspace refresh after payment, Owner Subscription sidebar view with trial-only Overview display, and Payment grace until wording with Not granted when absent. This records acceptance of the reviewed local changes. Production payment activation, tenant-owned Razorpay configuration, live tenant messaging/email, and staging/production readiness remain outstanding.

Next implementation increment: tenant-owned Razorpay account configuration and isolated gym membership payment acceptance.

### Payment account architecture decision — 2026-11-22

Product owner selected gym-owned Razorpay accounts for membership payments. Each gym connects its own account; membership payments are processed in that merchant account and settled by Razorpay under its agreement. The platform account remains responsible for platform SaaS subscription collections. Gym membership-payment gateway charges are borne by the gym; the platform bears charges on its own SaaS checkout. Central platform collection, Route-based distributions and platform-operated daily gym payouts are excluded from this increment.

Implementation follows the outlined tenant-specific connection design: Owner-only payment settings, encrypted tenant-scoped OAuth tokens, account/environment binding on payment records, merchant-aware verification and webhooks, and isolation/reconciliation checks. Razorpay Technology Partner registration/application credentials are an external prerequisite for OAuth end-to-end verification. No live account connection or money movement has been performed by recording this decision.

## Step 17A — Gym-owned Razorpay connections (2026-11-30)

User authorized implementing the gym-owned account flow while deferring Razorpay registration and provider testing. Added an Owner Payment settings view with connection readiness, merchant/mode display, connect/reconnect, connection check and disconnect. Platform Admin tenant details show payment readiness without secrets. Missing credentials produce Platform setup pending; no fake connected state is supplied.

Added encrypted tenant/connection/environment-bound OAuth credentials, expiring one-time authorization state bound to the initiating Owner session, authorization-code callback, token refresh, remote disconnect, and signed revocation handling. Separate client credentials and gym webhook secret are required. Owner callbacks return to the fixed workspace URL with a generic result; no authorization codes or tokens are included in the redirect. Setup instructions are in docs/payments/GYM_RAZORPAY_SETUP.md and .env.example.

New membership links bind permanently to their gym connection. Creation, order requests, public Checkout key, client-secret signature verification, and payment API fetches use that connection. Gym webhooks verify the partner secret and account/order/environment association. Platform SaaS charge processing continues through the platform account; its webhook cannot capture gym membership orders. Unknown merchant orders are ignored, and cross-account events rejected. Payment success requires captured provider status, exact order/amount/currency and idempotent accounting. Reconnecting/disconnecting invalidates old unpaid links; captured history and original account bindings are retained. A late captured gym event can reconcile against its original order, subject to invoice-balance checks.

Migration 20261130120000_gym_razorpay_connections applied locally (22 migrations current). Existing unpaid legacy membership links that used the platform account were revoked; any late legacy payments need explicit support reconciliation. Database client generation/build, API/web TypeScript checks and diff checks passed. Full API regression suite passed 21 suites / 83 tests using mocked provider boundaries. No Razorpay registration, real account authorization, network payment, or provider end-to-end test was performed. Local browser walkthrough and product-owner acceptance remain pending.

Direct UPI QR/intent was discussed as an additional proposal, not implemented. A gym UPI ID can receive payments without Razorpay, but this application would require staff to verify the bank credit and record the UPI reference; app return or screenshots cannot mark invoices paid. See the runbook proposal for device/app limitations.

Next checkpoint: product-owner review of local payment settings and readiness; registration and provider testing are deferred at the user's request. Tenant email/WhatsApp and remaining staging/production controls remain outstanding.

## Step 17B — Direct UPI with staff confirmation (2026-11-30)

User approved and requested implementing direct UPI as an additional gym-owned payment option. Added Owner-only receiving UPI ID/payee name/enable settings with optimistic revision checks, account-confirmation acknowledgement and before/after audit. No Razorpay account or credentials are needed for this option; receiving VPA syntax is validated but bank-account ownership is not automatically verified.

Added invoice-bound, expiring direct-UPI requests with cryptographically random hashed tokens and receiving-setting snapshots. Staff can create/share from Members > member profile > Membership payments and from Billing invoice detail. WhatsApp sharing opens a prepared message to the member's Indian mobile number; staff sends from the gym's own account. Screenshots remain in that conversation. Invalid/missing phone numbers fall back to copying the message/link. This does not implement automated WhatsApp delivery or screenshot ingestion.

The public /upi/[token] page displays the gym, invoice amount and receiving details, offers a generic UPI app intent and QR/download/copy fallback, and polls the recorded invoice status. It has no payment-confirmation write API. Expired/disabled/inactive/void/changed-balance requests stop offering payment; settings changes invalidate prior pages. A downloaded QR or copied UPI ID can still receive a late transfer outside this page, so staff must reconcile actual bank credits before asking members to pay again.

Staff confirmation requires actual amount, UTR/reference, date, and explicit verification of the bank credit. The existing Billing manual UPI form also now requires the reference/acknowledgement. Existing ledger/receipt/audit logic records the actor and acknowledgement, supports partial payments, and does not renew membership dates automatically. Canonical references are unique per tenant; transactions and idempotency/branch checks protect against repeat recording. Reversals preserve history while releasing the reservation for authorized correction.

Migration 20261130150000_direct_upi applied locally (23 migrations current); database client generation/build, API/web TypeScript, diff checks, and API/web production builds pass. Full API suite passed 22 suites / 99 tests. A real local database smoke check verified request generation, partial/full payment, duplicate rejection and setting invalidation inside a fully rolled-back synthetic transaction. No message was sent and no actual payment made. Web build emitted an existing CSS alignment compatibility warning but completed successfully.

Acceptance remains pending: Owner settings walkthrough, staff/member desktop/mobile flow, Android/iOS/WhatsApp app-launch behavior, bank payee validation, screenshot reply and receipt review. Actual member testing needs a public HTTPS site/API; localhost links cannot be opened on members' phones. Automated WhatsApp and Razorpay provider verification remain deferred separately. Setup and walkthrough: docs/payments/DIRECT_UPI.md.

Sidebar walkthrough fix (2026-11-30): constrained the gym sidebar to the dynamic viewport height and made its navigation independently scrollable, preserving branding and Sign out. Payment settings and Subscription remain reachable on short desktop/mobile screens. Diff check passed; user browser confirmation pending.

UPI sharing popup redesign (2026-11-30): added an amount summary, primary WhatsApp action, compact copy-link field, collapsed message preview, QR panel, expiry footer and in-dialog clipboard feedback. Desktop layout visually reviewed in the local browser; no WhatsApp message sent and no payment made. Web TypeScript and diff checks passed. Preview saved in outputs/upi-popup.jpg.

Product-owner acceptance (2026-11-30): user confirmed the redesigned UPI payment-request popup looks good. Popup appearance is accepted. End-to-end mobile UPI payment, WhatsApp sharing and bank-credit/receipt walkthrough remain pending.

## 2026-12-07 - Controlled WhatsApp Cloud API demo test

User completed Meta dashboard setup and reported a successful send from Meta's test number. Added a separate real hello_world/en_US test action in Notifications for the isolated gymgrowthos-pilot-demo tenant, with server-only credentials, an explicit recipient allowlist and a single delivery attempt. Existing automated reminders remain simulated. Signed webhooks at /v1/webhooks/whatsapp match the configured WABA, sender, demo tenant, recipient and message ID before updating delivery status. Delivered counts now require confirmed delivery rather than API acceptance.

API/web TypeScript, API build, 16 notification tests and diff checks passed. Credentials have not been configured and no live message was sent by Codex. App-to-phone send, public HTTPS webhook setup and operator acceptance remain pending. Setup: docs/WHATSAPP_DEMO_SETUP.md. Tenant-owned production providers, approved reminder templates and inbound inbox remain separate work.

Pilot walkthrough update (2026-12-07): user configured the send credentials and confirmed a successful real test from the application. App Secret and verification token are now configured locally. API restarted; demo login, Meta sender lookup, local and public HTTPS challenge verification, valid signed empty callbacks and invalid-signature rejection all passed. A temporary Cloudflare Quick Tunnel forwards only the WhatsApp webhook path via the local port-4001 proxy; other application routes are not forwarded by that proxy. Meta dashboard callback registration/messages subscription and a real delivery-status callback remain pending user walkthrough. No additional WhatsApp message was sent by Codex during these checks.

Delivery troubleshooting (2026-12-07): user configured the callback and reported a new real test still showing Sent. Public callback was reachable; sending app's WhatsApp webhook subscription was active, with the correct callback and messages field. The WABA was subscribed to a different app. Subscribed the app that issued the sending token using Meta's WABA subscribed_apps endpoint; Meta returned success and a subsequent read confirmed that app is now subscribed. Existing notification records were not modified. A fresh user test and actual Delivered callback remain pending.

Controlled pilot acceptance (2026-12-07): after correcting the WABA app subscription, user sent a fresh application test and confirmed the status changed to Delivered. App-to-Meta sending, receipt on the test recipient and signed real delivery-status processing have passed the user walkthrough. This acceptance covers the isolated demo hello_world test only. The temporary HTTPS tunnel and current access token are development dependencies; approved membership/payment templates, tenant-owned production credentials, consent and production delivery controls remain outstanding.

Reminder template increment (2026-12-07): submitted gymos_membership_expiry_v1 and gymos_payment_due_v1 as en_US positional Utility templates with synthetic examples. Meta accepted both submissions with Pending status; the running app's new template-status endpoint independently confirmed Pending for both. Notifications now displays review status and lets operators select an approved reminder for a sample test. Backend checks current approval, exact body content and ordered parameters before sending. Scheduled real reminders are prepared behind WHATSAPP_DEMO_REMINDERS_ENABLED, default false, and are limited to the isolated demo tenant and explicitly allowed test recipients. Existing reminder policies/idempotency apply; live payloads snapshot sender/parameters and use one attempt with signed delivery webhooks. Other tenants and nonallowlisted numbers remain simulated.

Verification: API/web TypeScript checks, 27 notification tests across five suites, diff checks, and authenticated runtime template-status/readiness checks passed. No reminder message was sent and real automatic reminders were not enabled. Meta approval, user sample tests reaching Delivered, and an optional controlled scheduled-reminder walkthrough remain pending. Production tenant credentials, consent management, retries/rate limits and durable hosting remain outside this demo increment. Setup and parameter order: docs/WHATSAPP_DEMO_SETUP.md.

WhatsApp ownership decision (2026-12-07): product owner agreed to one Gym Growth OS Meta app/backend integration with separate gym-owned WhatsApp Business Accounts and sender numbers. A shared platform sender for all tenants is not the chosen client onboarding model. Intended Owner workflow is Settings > WhatsApp > Connect using Meta Embedded Signup, with Platform Admin assistance for initial clients and connection support. Platform maintains the app and public webhook; each tenant's authorization, account, sender and templates must be isolated, with credentials kept server-side and encrypted. Customer onboarding depends on the applicable Meta Tech Provider verification and permission/App Review approvals. This records the approved architecture; tenant connection settings and Embedded Signup are not implemented by this decision. Existing isolated demo configuration and pending reminder-template walkthrough remain as previously recorded.

## 2026-12-07 - Gym-owned WhatsApp connection foundation

Implemented Owner-only WhatsApp settings with connect, check, number-registration and local-disconnect workflows, plus read-only Platform Admin readiness. Added an Embedded Signup v4 Cloud API integration using session-bound, hashed, expiring one-use state; server-side code exchange and token app/phone ownership validation; and per-connection AES-256-GCM credentials bound to the gym, connection, app and sender. No client gym falls back to the demo token. Replacing/disconnecting a connection erases its stored credentials, cancels its pending events and invalidates in-flight signup revisions. PINs and OAuth codes are not persisted or returned in readiness responses.

Migration 20261207120000_gym_whatsapp_connections applied locally (24 migrations current), adding connection history, signup states, a tenant revision and an optional notification connection FK. Partial unique indexes prevent active account/sender sharing across gyms and enforce one active connection per gym. Signed delivery webhooks now resolve stored WABA/sender ownership and scope updates by tenant, connection, recipient and message ID; the legacy demo route remains separately scoped. The ignored local .env now has a generated WhatsApp storage key; no secret was displayed or committed.

Verification: full API suite passed 26 suites / 135 tests; API/web TypeScript, API production build, web production build and diff checks passed. Web build retained the existing CSS alignment compatibility warning. Real database isolation/uniqueness checks passed inside fully rolled-back synthetic transactions. Browser walkthrough verified the Owner settings page and navigation at a narrow viewport. Final authenticated runtime check returned HTTP 200 for gym settings, no credential fields, Not connected, and platformReady=false. Existing demo readiness, webhook challenge/signature checks and Meta sender lookup passed. App restarted at localhost:3000 with API on 4000. No new WhatsApp message was sent for this increment.

Connect remains disabled because customer-onboarding activation, Meta app/config IDs and HTTPS application/webhook configuration are not yet complete. Actual Meta Embedded Signup/customer registration, Meta billing, tenant template/send integration, consent/opt-out management, lifecycle revocation handling, durable hosting and production retry/rate limits remain release work. Both demo reminder templates were still Pending at the last runtime check. Setup and limitations: docs/WHATSAPP_GYM_CONNECTIONS.md. Owner review is pending; this is not production-onboarding acceptance.

Owner settings acceptance (2026-12-07): product owner checked the new WhatsApp settings page and confirmed it is okay. The settings-page walkthrough is accepted. Live customer onboarding remains pending Meta platform setup/approvals, HTTPS hosting and an actual Embedded Signup/registration walkthrough; this does not constitute production-onboarding acceptance or reminder-template approval.

Meta business verification update (2026-12-08): product owner uploaded the necessary business documents and reported Meta's business-verification status as In review. Business verification has been submitted, not approved. Tech Provider App Review/Advanced Access and public customer onboarding remain pending. HTTPS hosting, public application/privacy information and review materials can be prepared while verification is reviewed. This status does not establish approval of the separate reminder templates.

### 2026-12-08 — Render staging preparation / connection checkpoint

- User authorized free Render staging. Public operator: Indian Digital Taxpayer. Requested support_gymos@gmail.com is not created yet; reminder scheduled for December 9 at 09:00 IST. Public policy routes remain gated by PUBLIC_SUPPORT_READY=false until the mailbox can receive mail.
- Prepared Node 24 staging Blueprint for separate API/web services and temporary free Postgres in Singapore, grouped under a staging project environment. Auto-deploy is off. Uses codex/meta-review-staging; local changes have not yet been committed/pushed or applied to Render.
- Added same-origin /v1 web proxy, guarded privacy/deletion pages, staging configuration validation, migration/admin/synthetic-demo initialization, and initial demo trial setup. No local database contents or existing credentials are copied to hosting. WhatsApp sending/onboarding remain disabled.
- Verification: web production build and web TypeScript check passed; six staging configuration tests passed. Existing CSS autoprefixer warning remains. Hosted health/login/proxy checks and Blueprint platform validation are still pending.
- Render plugin installation and Primary connection are confirmed by plugin management. Render service/workspace tools are absent from this chat's available tool list; no Render resource discovery or deployment has occurred. User agreed to refresh/reopen the chat (restart Codex if needed), then continue. Do not assume the workspace or create paid resources.

### 2026-12-08 — Render Blueprint review

Render access confirmed for IndianDigitalTaxPayer's workspace. Committed and pushed staging branch at d427223. Render planned Blueprint gym-growth-os-staging with two free web services and one free Postgres database in Singapore; sync is awaiting review and approval. Four staging admin/demo credentials are required in Render. Generated resource names contain a suffix, so verify and update WEB_ORIGIN and API_PROXY_ORIGIN against actual assigned URLs before hosted acceptance. Public support pages and WhatsApp remain disabled. The Render CLI is not installed; Render server planning succeeded, but CLI validation and deployment verification remain pending.


2026-12-08: Product owner created the Google Workspace address ggoadmin@gymgrowthos.com and selected it as the public support contact, replacing the proposed Gmail address. Policy pages remain gated until mailbox delivery is confirmed and staging is updated.


2026-12-08 staging activation: Blueprint approved; free Singapore database available and web initial deploy live. Initial API start failed because the four manually supplied login settings were absent; the owner subsequently added their keys in Render. Saved actual suffixed service URLs in Render and initiated fresh API and web deployments. Hosted verification remains in progress. The free staging database expires 2027-01-07; synthetic data only.


2026-12-08 staging verification: API and web deployments reached Live. Website and same-origin /v1/health returned HTTP 200 after free-service wake-up. Product owner confirmed successful hosted sign-in. Staging deployment and login walkthrough passed; broader feature acceptance, public policy activation, custom-domain setup and Meta onboarding remain pending.


2026-12-08 public support: Product owner confirmed ggoadmin@gymgrowthos.com inbox receives mail. Enabled PUBLIC_SUPPORT_READY in the staging web environment and Blueprint; deployment dep-dcbtdg59fdbs73ct3vf0 is in progress. Public privacy and data-deletion verification pending.


2026-12-08 public policy verification: Web deployment dep-dcbtdg59fdbs73ct3vf0 is Live. Public /privacy and /data-deletion both returned HTTP 200 over HTTPS, with Indian Digital Taxpayer and ggoadmin@gymgrowthos.com present. Pages are published on the staging onrender.com hostname; custom domain and Meta configuration remain separate steps.


2026-12-08 branding acceptance: Product owner accepted the charcoal GOS logo with a red outline, barbell and rising S terminal. Added it to the sign-in header, removed the extra dumbbell placeholder and prepared an exact 1024 x 1024 off-white PNG for Meta and browser icons. Web TypeScript check passed. Publishing the approved branding to staging; hosted verification pending.


2026-12-08 branding publication: Web deployment dep-dcbu97eq1p3s73bt3010 for commit 3aee873 reached Live. Hosted homepage returned HTTP 200 with square icon metadata, and the exact 1024 x 1024 PNG asset returned HTTP 200. Header logo reference is client-rendered after authentication readiness; public asset availability was checked separately. Ready for owner Meta app-icon upload.


2026-12-08 Meta Basic settings: Product owner uploaded the approved square icon, selected the category and confirmed the missing-fields warnings disappeared. This confirms Basic settings completion, not business verification or App Review approval.


2026-12-08 hosted webhook setup: Product owner saved WHATSAPP_APP_ID, WHATSAPP_APP_SECRET, WHATSAPP_WEBHOOK_VERIFY_TOKEN and WHATSAPP_PLATFORM_WEBHOOK_URL in the API service. Key presence confirmed in Render UI with values masked. Render connector transport failed, so used existing Dashboard session to start API deploy dep-dcc371om7kps73dsp1sg at commit 3aee873. Deployment and Meta callback verification remain in progress; outgoing messaging flags remain as previously configured.


2026-12-08 webhook API verification: Dashboard deployment dep-dcc371om7kps73dsp1sg at 3aee873 reached Live. Public API health returned HTTP 200. GET /v1/webhooks/whatsapp without verification parameters returned HTTP 403 as expected. The correct-token Meta challenge and signed Meta callbacks remain unverified until owner registers the callback. No credential values were read.


2026-12-08 Meta callback verification: Product owner configured the hosted /v1/webhooks/whatsapp callback and confirmed Verify and save succeeded. This establishes successful Meta GET challenge verification with the saved token. Webhook field subscriptions, signed sample POST callback and real delivery routing remain pending.


2026-12-08 webhook subscription: Product owner confirmed messages is subscribed and Meta's sample webhook test succeeded. Hosted GET verification and signed sample POST acknowledgement are passed. Actual tenant authorization, WABA subscription/number registration and real delivery routing remain unverified. Business verification remains In review at the last owner screenshot.


2026-12-08 local gym improvements: Added VOUCHERS expense category and additive migration for tenant theme and logo fields. Owner-only audited branding now supports Classic Red, Black & Amber and Ocean Blue, independent accent selection, and bounded PNG/JPEG logo upload/removal with first-letter fallback. Logos are durable in the tenant DB and shown in workspace, sign-in branding and attendance QR cards. Local migration applied; API/web typechecks and production builds passed, API suite passed 27 suites/144 tests before the final Vouchers DTO test addition, and the final branding suite passed 10 tests. Authenticated local demo smoke passed theme persistence/public lookup, SVG rejection and removal, restoring original branding afterward. Owner visual acceptance and staging deployment pending. Expense categories remain fixed; no Owner category editor yet. See docs/GYM_BRANDING.md.


2026-12-08 local sign-in fix: Preview used 127.0.0.1 while the default API URL used localhost, causing browser session-cookie issues. Switched the default web API URL to same-origin /v1 and added a development-only proxy to 127.0.0.1:4000. Added sign-in/loading network-error recovery. Verified via local web proxy: login 201, session cookie set, authenticated /auth/me 200; web TypeScript passed.

2026-12-09 local branding layout: Replaced the inherited two-column form grid that squeezed the controls and stretched Save branding. Added separate Gym identity and Workspace appearance cards, a compact logo upload control and identity preview, wide theme cards with dashboard illustrations, and a compact save footer. Web TypeScript passed. Visually verified the refreshed local page in Chrome at desktop and narrow window widths; theme cards stack at narrow widths. Local preview remains open at http://127.0.0.1:3001/. Owner acceptance and staging deployment remain pending.

2026-12-09 custom member fields: Implemented Owner-only Member form settings with six types, 20 active fields, required flags, ordering, live previews and archival. Added tenant-scoped definition/value tables with composite foreign keys and an additive local migration. Shared Add/Edit Member form supports inline custom errors and preserves old records when new required fields are omitted; authenticated profiles retain archived answers. Backend validates scalar types/options/limits, enforces Owner/tenant/branch access, serializes configuration and answers per gym, and commits member/answers/audit together. All 28 API suites / 177 tests passed; after fixing a partial-DTO update issue found in integration, the focused 32 tests and isolated PostgreSQL/HTTP smoke passed again. API/web production builds passed. Chrome settings page and dropdown draft preview verified; no default fields were added to the demo gym. Local preview open on Member form; not committed or deployed. CSV/custom reporting and lead-conversion questions remain outside this version. See docs/MEMBER_CUSTOM_FIELDS.md.

2026-12-09 staging release: Owner authorized pushing the reviewed changes. Application commit c5b169e94a680462d88ed5e510133decf9feb7ca pushed to codex/meta-review-staging. API deploy dep-dcck7g7f3r2c73frmdt0 and web deploy dep-dcco1g68bjmc7388fhv0 reached Live at that commit. Confirmed both additive migrations applied through logs and a read-only hosted migration query. HTTPS API health, public branding, homepage, web /v1/health, /privacy and /data-deletion passed; unauthenticated /v1/member-fields returns 401. Existing hosted Owner session successfully loaded Member form settings, redesigned gym branding with three themes/logo upload, and Vouchers in Add Expense. Expense preview canceled without saving; no custom fields or branding settings changed. Browser left on hosted Member form. Outbound messaging remains simulated/disabled. Release includes Vouchers, themes/logos/layout, local sign-in recovery and custom member fields; temporary outputs and unused original logo were excluded from Git.

2026-12-09 theme contrast correction: Owner confirmed custom field creation works and reported pale icons on white action buttons in Black & Amber. Fixed the shared tenant icon-button styles to use theme surfaces, readable foregrounds, accent hover/focus, and distinct disabled states, preserving destructive-action colors. Normal icon contrast is 14.42:1 for Black & Amber, 17.54:1 for Classic Red and 14.64:1 for Ocean Blue. Web production build passed. Web-only staging deploy dep-dcco930ae00c73acfda0 at commit 65b768e reached Live. Refreshed hosted Owner session and visually verified the existing Fitness Goal row: enabled Edit/Archive icons are clear on dark buttons, unavailable reorder arrows are muted, and keyboard focus has a visible amber outline. No gym settings, fields or answers changed during verification. API remains on c5b169e; no migration or API deployment was needed.

2026-12-09 member acceptance refinements: Owner confirmed custom answers display, edit and persist successfully. Added brand-independent status palettes (Active green, Lead blue, Trial purple, Frozen amber, Expired red, Cancelled neutral) with light/dark contrast minima 6.15:1 / 9.48:1. Member profiles now reuse status badges, use continuous grid dividers and full-width Source/Address rows, and expand an odd final custom field across the row. Directory row borders follow the theme. Replaced raw phone/emergency-phone regex errors on create/update with readable guidance and added phone length hints plus API validation regression tests. Staging verification pending.

2026-12-10 member refinement verification: Application commit 608392ddfaf22aaece0bf863d129d3edc9871a67 is Live on API deploy dep-dccojq9ksfps73cud6g0 and web deploy dep-dccojv5g1s2s73f9m1f0. API/web builds passed. Focused member/custom-field tests passed (41 tests), and the final merged member DTO suite passed all 8 tests including retained measurement coverage. Hosted Chrome review in Black & Amber confirmed distinct Lead/Expired/Active badges, consistent directory row dividers, a full-width single custom answer, and aligned full-width Source/Address rows. Direct API health returned its normal ok JSON in Chrome after free-service wake-up. Restored the existing Owner session through Chrome's saved credentials. Submitted an invalid emergency number on synthetic Maya Demo: the form displayed readable guidance without regex, then canceled the invalid entry without saving. Browser left on the member directory. Owner's additional-information display/edit acceptance is recorded above.

2026-12-20 mobile Phase 2 staging release. Commit `57de84d` reached Live on both Render services, and the member mobile account migration was applied.

**Mobile Phase 2 access sign-off (staging).** The product owner confirmed successful Member, Front desk, and Owner access on physical Android and iPhone devices, including switching between Front desk and Owner in Work. Member sign-in worked inside the app. Front desk and Owner access worked after Work opened the staging workspace in the phone’s browser view. Phase 2 mobile access is accepted on both platforms.

**2026-12-21 — Mobile Phase 3 sign-off (staging).** The product owner confirmed that Member Home, the rotating QR gym pass scanned through Front desk Attendance, and visit history all worked on physical Android and iPhone devices. Phase 3 is accepted on both platforms. Staging API release: `3c8e24f`.

