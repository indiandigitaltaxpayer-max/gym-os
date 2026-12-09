# Gym branding and expense categories

Implemented locally on 8 December 2026 and deployed to Render staging on 9 December 2026 at application commit c5b169e. Owner accepted the local layout; hosted branding controls were checked in the existing Owner session.

Owners open Gym branding to set the gym display name, choose Classic Red,
Black & Amber or Ocean Blue, and upload or remove a gym logo. Theme cards
preview each palette; selecting a theme picks its matching accent. The accent
can also be adjusted independently. Changes apply to the gym after Save branding.

Logo uploads accept PNG or JPEG files up to 5 MB in the browser. The browser
re-encodes and resizes them to a maximum 512-pixel edge. The API accepts only
canonical PNG/JPEG data URLs up to 256 KB, checks image signatures and dimensions
(maximum 2048 pixels per edge), and rejects SVG and remote image URLs. Small
logo payloads live in the tenant database record, so service restarts do not
erase them. They are public gym identity assets, visible through the existing
workspace branding lookup. Do not upload confidential images.

Only an authenticated Owner may save branding. The tenant comes from the
session. Audits record theme, name, color and whether a logo exists, without
embedding the image payload. Upload and remove changes are staged in the form
until saved. Gym logos appear in the sidebar, branding preview, workspace
sign-in identity and member attendance QR cards. The platform GOS logo remains
the platform identity. When a gym has no logo, the first-letter badge appears.

Expense categories remain application-defined. Vouchers is now available in
the expense form, reporting and exports alongside the existing categories.
There is currently no Owner screen to create, rename or retire expense
categories. That would require a separate tenant-specific category management
workflow with historical reporting behavior defined.

Migration: 20261208180000_gym_branding_themes_logos. Deploy API/database updates
before the web update when releasing this feature. No customer messaging
settings are changed by this feature.
