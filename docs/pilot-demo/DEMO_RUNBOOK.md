# Gym Growth OS Pilot Demo Runbook

**Audience:** prospective gym owner or pilot partner  
**Target runtime:** 12 minutes for the product workflow, followed by an optional 2-minute SaaS onboarding view  
**Environment:** local only; synthetic demo tenant; Razorpay Test Mode only

## Before the meeting

1. Start local PostgreSQL, API, and web services using the Windows commands in `PRODUCT_OWNER_MANUAL.md`.
2. Configure `DEMO_OWNER_EMAIL` and `DEMO_OWNER_PASSWORD` in the local `.env`. Keep them different from the Pulse Fitness credentials.
3. Run `pnpm db:demo:refresh`. This command creates or refreshes only the fixed `gymgrowthos-pilot-demo` tenant and refuses reserved-ID ownership mismatches. It is idempotent and does not delete operator-created demo records.
4. Sign in at `http://localhost:3000` with workspace `gymgrowthos-pilot-demo` and the demo Owner credentials.
5. Confirm the dashboard, Leads, Members, Memberships, Billing, Finance, Attendance, Reports, and Platform Admin pages load. Use only synthetic data and Razorpay Test Mode.
6. Keep the capability card and feedback sheet open for the conversation.

## 12-minute workflow

| Time | Show | Story and transition |
| --- | --- | --- |
| 0:00-0:45 | Owner dashboard | “The goal is one operating view for growth and daily operations.” Point to the current operational indicators and explain the local demo uses synthetic data. |
| 0:45-2:00 | Leads | Open Nila Prospect, show its completed trial, follow-up task, and activity timeline. Discuss how staff can track the next action and convert a prospect when the gym is ready. |
| 2:00-3:15 | Member and membership | Show the member profile and membership status, plan, and expiry. Explain how conversion/assignment connects a prospect to an operational member record. Avoid creating extra records unless the prospect asks to see the live action. |
| 3:15-5:15 | Billing | Show an invoice, outstanding due, and shareable member payment link. Explain UPI/card checkout is wired to Razorpay Test Mode in this local build; do not claim live settlement or production reconciliation. |
| 5:15-6:30 | Attendance | Show the QR-source check-in record and explain the front-desk/QR workflow. If demonstrating a fresh scan, use the synthetic tenant and a test member only. |
| 6:30-8:00 | Renewals and follow-up | Show the member whose membership expires soon and the scheduled lead follow-up. Ask how the gym currently handles these reminders. WhatsApp delivery is simulated in this build. |
| 8:00-10:30 | Reports | Show branch/date filters and member, attendance, lead, and revenue views. Explain that synthetic demo payment data is explicitly marked `DEMO` and does not represent real funds. |
| 10:30-11:15 | Finance | Show the synthetic captured collection, paid rent/utilities/marketing expenses, one unpaid supplies bill, and the cash-basis estimated surplus/margin. Explain that this is an operational estimate, not formal accounting or tax reporting. |
| 11:15-12:00 | Close on outcomes | Ask which two workflows would save the most staff time or improve renewals. Capture baseline and target measures on the feedback sheet. Agree on a scoped pilot only after production-readiness prerequisites are addressed. |

The demo refresh creates three paid synthetic expenses (rent, utilities, and
marketing) plus one unpaid supplies expense for the current month. Values are
intentionally small to fit the synthetic captured payment and keep the sample
P&L positive. Refresh also dates the demo payment within the current month so
the default Finance date range has collection data.

## Optional 2-minute multi-gym story

Open Platform Admin and show the tenant directory and the separate demo tenant. Explain that each gym is a separate tenant/data boundary; a branch is a location within one gym. Show provisioning as the SaaS operator workflow, and state that production hosting and automated customer subscription billing are not live yet. Do not create a prospect tenant during an exploratory demo.

## Close and follow-up

- Ask the prospect to rank the workflows: member onboarding, renewals, payment collection, attendance, lead follow-up, and reporting.
- Record branch count, current member count, data-import format, payment provider, WhatsApp needs, and decision timeline.
- Define one measurable 30-day pilot outcome and capture current baseline values before proposing targets.
- Do not enter prospect/customer real member or payment data into this local demo tenant.

## Reset and data behavior

`pnpm db:demo:refresh` re-applies the known synthetic baseline using stable fixture IDs. It is safe to run repeatedly and scoped to the fixed demo tenant. It does not truncate the tenant, delete manually created demo records, modify Pulse Fitness, or change tenant sequence counters. Use the demo tenant as disposable local demo data, not as a customer workspace.
