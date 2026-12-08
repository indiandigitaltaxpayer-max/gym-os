# Gym Growth OS - Pilot Demo Capability Card

**As of 30 October 2026 | Local MVP build | For product demonstrations**

## Available in the local MVP

- Multi-tenant foundation with separate gym workspaces and branches.
- Gym Owner and staff roles with permission and branch-aware access.
- Members, membership plans, assignment, renewals, and lifecycle status.
- Invoices, dues, manual payment records, and member payment links.
- Razorpay checkout in **Test Mode** for UPI/card test transactions.
- Finance workspace with synthetic collections, paid and unpaid expenses, and a clearly labeled cash-basis operational P&L estimate.
- Front-desk and QR attendance workflows.
- Lead pipeline, follow-up tasks, conversion, and activity history.
- Operational and financial reports with date/branch filters and CSV export.
- CSV templates, preview, validation, and owner-only import workflow; full import/re-import/reconciliation manual acceptance remains pending.
- Platform Admin tenant provisioning and lifecycle controls in the local app.

## Demonstration-only or not production-ready

- Demo tenant records are synthetic. The sample captured payment is tagged `DEMO`; no real funds were collected. Finance expenses are sample data and do not represent actual gym costs.
- WhatsApp delivery uses the simulated provider. No real WhatsApp messages are sent.
- Razorpay is configured for test transactions. Production keys, webhook deployment, reconciliation, refunds, and settlement operations are not accepted.
- Local application and PostgreSQL only. Render staging has not been activated; uptime, backup, disaster recovery, and production security controls are not demonstrated.
- CSV successful-import and duplicate-import scenarios await a later manual walkthrough.
- Customer subscription billing to gyms is not yet implemented.

## Deferred roadmap

- TOTP MFA; live WhatsApp Cloud API and approved templates.
- Production payment operations and tenant subscription billing.
- Member mobile app, class booking, workouts, trainer management, RFID/biometric devices.
- S3-compatible document storage, PDF outputs, scheduled reporting, and advanced analytics.
- AI-based churn scoring, lead prioritization, recommendations, and natural-language analytics.

## Demo boundary

Present capabilities as they behave in the local build. Do not describe simulated delivery, test payments, synthetic data, or planned infrastructure as live production service. Confirm pilot scope, customer data handling, and production prerequisites before discussing a real-data pilot.
