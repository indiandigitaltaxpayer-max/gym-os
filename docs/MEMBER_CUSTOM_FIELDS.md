# Custom member fields

Owners open **Member form** in the workspace navigation to add, edit, reorder, preview and archive up to 20 active custom fields. Both Add Member entry points use the same form, with custom fields under **Additional information**. Answers appear in the authenticated member profile, including historical answers for archived fields.

## Field behavior

- Short text: 200 characters; long text: 2,000 characters.
- Number: finite numeric value between -1 trillion and 1 trillion.
- Date: an exact, valid YYYY-MM-DD calendar date.
- Dropdown: 1–30 distinct choices, up to 80 characters each.
- Checkbox: boolean. A required checkbox must be checked.
- Labels are trimmed, limited to 80 characters and unique within a gym, including archived definitions.
- A field's ID stays unchanged when renamed. Types cannot change while answers exist. Dropdown choices can be added; existing choices cannot be removed while answers exist.
- Archive hides a field from entry forms without deleting answers. There is no hard-delete endpoint or restore UI in this version.
- Required fields apply to manual member creation. PATCH validates only explicitly submitted custom fields, allowing old records to remain incomplete until those fields are edited. Null/blank clears an optional answer; false and zero remain valid values.

## Storage and authorization

`MemberCustomField` stores tenant-scoped definitions and `MemberCustomFieldValue` stores one typed JSON scalar per member/field. Composite foreign keys bind both references to the same tenant. Existing member columns stay unchanged. The additive migration is `20261209090000_member_custom_fields`.

The API requires an authenticated, active gym session. Definition mutations require `gym.configure` and an Owner role checked in the service. Active definitions require `member.read`; archived definitions and aggregate answer counts are Owner-only. Answers inherit existing member read/write permissions and branch restrictions. Public branding and general member list responses do not contain answers.

Definition mutations and manual member saves acquire a tenant row lock inside the transaction. This serializes active-field limits, definition validation and answer writes. Member data, custom answers, sequence changes and audit events commit or roll back together. Configuration audit metadata contains no member answers.

## API

| Endpoint | Purpose |
| --- | --- |
| GET /v1/member-fields | Active fields in display order |
| GET /v1/member-fields?includeArchived=true | Owner configuration list |
| POST /v1/member-fields | Create definition |
| PATCH /v1/member-fields/order | Complete active ID list as `{ "ids": [...] }` |
| PATCH /v1/member-fields/:id | Edit definition |
| POST /v1/member-fields/:id/archive | Preserve and archive definition |
| POST /v1/members | Standard member data plus optional `customFields` object keyed by field ID |
| PATCH /v1/members/:id | Partial custom answer updates |
| GET /v1/members/:id | Includes `customFieldValues` with current labels and archive status |

Invalid answers return HTTP 400 with `fieldErrors` keyed by field ID, displayed beside form inputs. Unknown, foreign and archived IDs are rejected. Definition changes made while a member form is open can require reopening it.

Custom CSV import/export mapping, lead-conversion questions, conditional fields, file uploads, per-plan fields and custom-field reporting are outside this version. Existing import and lead conversion flows continue to create standard member records; custom details can be completed in Edit Member afterward.

## Local validation

Applied the migration to local PostgreSQL. API suite: 28 suites / 177 tests passed. Following the partial-DTO correction, the 32 focused custom-field tests passed again. API and web production builds passed. Chrome visual verification covered the Owner settings empty state and live dropdown field preview without adding default fields to the demo gym.

The local-only integration check creates isolated synthetic gyms and removes only its fixture IDs in `finally`:

```powershell
node --env-file=.env apps/api/scripts/member-fields-smoke.cjs
```

It verifies all six types, transaction rollback, required-field compatibility, staff entry, Owner-only configuration, gym/branch isolation, database foreign keys, rename/history, archival, optional clearing, ordering and concurrent field-limit enforcement. Run after generating/building the database package, deploying local migrations and starting the API at 127.0.0.1:4000. It refuses non-local database hosts.

Deployed to Render staging on 9 December 2026 at application commit c5b169e. Both API and web deployments reached Live. The hosted migration records confirm both new migrations applied. The existing Owner session loaded Member form settings successfully. Homepage, same-origin API health, privacy and data-deletion pages returned HTTP 200. Hosted checks did not create custom fields or change gym branding.
