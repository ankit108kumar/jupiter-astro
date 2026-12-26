# Saved Records ownership integration — implementation plan

## Source of truth and scope

The existing, user-supplied Google Sheets Apps Script is the source of truth for the Apps Script Web App. It is an existing live API, not a Vercel API.

There must be **no separate or replacement Apps Script implementation** in this repository. The unapproved duplicate `ops/apps-script/SavedRecords.gs` has been removed. Any Apps Script changes must be made as a minimal, reviewed patch to the existing deployed script supplied by the user, preserving all unrelated live-only code.

This document describes the intended integration only. It does not authorize deployment, changes to the live Apps Script project, Script Properties, or the Google Sheet.

## Existing Apps Script behaviour to preserve

- Existing `doPost(e)` dispatch and Kundali Entry save/update behaviour.
- Existing `doGet(e)` routes, including `verifyEmail` JSONP and public autocomplete.
- `verifyAuthorizedEmail_(email)`, including the existing `.authorized` lookup and cooldown.
- `logEvent` and the existing `.logs` schema/behaviour.
- `generateUniqueId_(sheet)` and the existing record ID format.
- Existing Kundali Entry columns A:J and all existing callers.
- Column K must remain untouched.

## Locked ownership policy

Column L is `Owner / Access`.

| Column L | Meaning |
| --- | --- |
| Verified, normalized email | Private record owned by that email |
| `ALL` | Shared record |
| Blank legacy value | Treat as shared (`ALL`) |

- Anonymous users can read shared and blank legacy records only.
- Authenticated regular users can read shared records and their own private records.
- Regular users can update only their own private records.
- Shared records are read-only to regular users.
- The four administrators configured centrally in `lib/admin-access.js` can read and update all records.
- New records created by administrators are assigned `ALL`.
- New records created by authenticated regular users are assigned their verified, normalized email.
- Anonymous saves are assigned `ALL`.
- Updates preserve the existing owner and permanent ID.
- Existing login eligibility and authorization policy must not be changed.
- No second administrator email list is to be created in Apps Script.

## Minimal repository changes

1. Keep the existing same-origin `/api/saved-records` endpoint as the website's server-side bridge to the existing Apps Script Web App.
2. Reuse the existing server authentication/authorization path; do not introduce a new login system or change login eligibility.
3. Keep the single administrator list in `lib/admin-access.js`, shared with Knowledge Studio.
4. Apply ownership filtering and update authorization in the Saved Records server path, while retaining authoritative ownership checks in Apps Script.
5. Keep `SAVED_RECORDS_PROXY_ENABLED` unset or false by default. The API must return HTTP 503 without contacting Apps Script until the matching Step 2 handler has been installed and explicitly enabled.
6. Require every returned record to contain an explicit ownership field (including an explicit blank value for legacy shared rows). Missing ownership metadata is a protocol error and must fail closed; it must never be silently interpreted as shared.
7. Require a successful save response to include the complete saved record, its permanent ID, and explicit owner metadata so the workspace can correctly calculate update permission.
8. Update only the existing Saved Records workspace callers needed to use the endpoint; preserve the existing panel UI, local recent-chart history, cache behaviour, and 15-minute refresh unless a specific required compatibility fix is demonstrated.
9. Reject over-length fields with a validation error; never silently truncate user data. For IP metadata, use only the hosting platform's trusted `x-real-ip` value, not client-supplied `x-forwarded-for`.
10. Keep tests focused on the locked ownership matrix, fail-closed protocol behaviour, proxy gate, and API integration. Do not refactor unrelated files.

## Minimal changes to the existing Google Sheets Apps Script

After reviewing the currently deployed source against the user-supplied source snapshot:

1. Add only the required server-to-server request branch to the existing `doPost(e)` dispatcher, without replacing `doPost`.
2. Protect that branch with a shared-secret signature, timestamp validation, and one-time nonce/replay protection. Keep the secret in Script Properties; never place it in browser code or commit it.
3. Derive actor identity and admin status only from the authenticated server request. Do not trust owner, email, or admin values supplied directly by a browser.
4. Add the minimal read operation that returns only records the actor may read, using Column L.
5. Add the minimal save/update operations:
   - save: assign `ALL` to anonymous/admin-created records and the verified email to regular authenticated users;
   - update: permit administrators or the existing owner only, write B:J, and preserve A and L.
6. Treat blank Column L as `ALL`; never overwrite Column K. Return that ownership value explicitly for every record (for example, `owner: ""` for a blank legacy cell).
7. For list responses, return `{ success: true, records: [...] }`, with each record carrying an explicit `owner` property. A missing property is not equivalent to a blank cell.
8. For save responses, return `{ success: true, id: "...", record: { ...complete saved record..., owner: "..." } }`. The returned record ID must equal the top-level ID.
9. For update responses, return success only after verifying the stored owner and preserve both Column A (ID) and Column L (owner).
10. Preserve `verifyEmail`, `verifyAuthorizedEmail_`, `logEvent`, autocomplete, existing ID generation, and legacy callers. Do not disable existing routes or introduce cutover flags until separately reviewed and explicitly approved.

## Verification before any deployment

- Compare the current deployed Apps Script with the supplied original source; identify any live-only differences before preparing a patch.
- Test anonymous, two distinct regular users, and each configured administrator.
- Verify shared/blank visibility, private ownership isolation, owner-only updates, administrator access, and save ownership assignment.
- Verify IDs, columns A:J, Column K, Column L preservation, explicit owner metadata (including blank legacy ownership), the exact list/save response contract, `.authorized`, `.logs`, autocomplete, `verifyEmail`, and legacy save/update callers.
- Keep `SAVED_RECORDS_PROXY_ENABLED` disabled until the Apps Script handler and repository API contract have been tested together. Enabling it is a separate, explicit rollout step.
- Run repository tests and inspect the exact diff for unrelated changes.
- Obtain explicit approval before changing the live Apps Script, Script Properties, Google Sheet, or deploying either side.

## Explicit exclusions

No separate Apps Script source file, no replacement of the live API, no Google Sheet schema changes beyond using Column L, no Column K changes, no new database, no login-policy changes, no unrelated UI changes, and no production deployment without explicit approval.


## Additional security review — ownership race and abuse controls

### Update-time ownership recheck

The Vercel API performs a fresh ownership listing immediately before forwarding an update. This is a preflight check only; it is not an atomic guarantee because the listing and sheet write are separate Apps Script requests.

The Apps Script update handler remains the authoritative enforcement point. For every update it must, within the same Apps Script critical section used for the write:

1. Acquire the script lock.
2. Re-read the target row using its permanent Column A ID.
3. Read the current Column L owner value from that row.
4. Treat a blank Column L value as shared (`ALL`).
5. Re-evaluate the actor against the current owner and current administrator policy.
6. Reject the update if the actor is no longer permitted.
7. Write only the permitted record fields while preserving Column A (ID), Column K and Column L (owner).
8. Release the lock in a `finally` path.

The ownership check must not rely solely on the earlier Vercel list response or on an owner value supplied by the browser. This requirement is recorded as a deployment gate; the exact live Apps Script source must be inspected before it can be marked verified. No Apps Script source or live Sheet was changed by this repository update.

### Anonymous-write abuse assessment

Anonymous saves are intentionally supported and are assigned shared ownership (`ALL`). This creates an abuse surface: an unauthenticated caller can repeatedly invoke the public Vercel endpoint, causing server-signed Apps Script writes. HMAC protects the Apps Script endpoint from unsigned direct requests, but it does not rate-limit calls through the public Vercel bridge.

A rate-limit change must remain separate from ownership and authorization logic. Recommended design:

- Apply limits only to anonymous `save` operations initially; do not change authenticated reads, ownership visibility, administrator access or owner-only update rules.
- Enforce limits at the Vercel API boundary using a shared, durable rate-limit store. Do not use process-local memory because serverless instances do not share reliable counters.
- Key limits using the trusted hosting-platform client IP; never trust browser-supplied `x-forwarded-for`.
- Return HTTP 429 with a retry interval when a limit is exceeded.
- Add a bounded request-size check before consuming rate-limit capacity.
- Record only the minimum data needed for abuse control; avoid storing raw IP addresses longer than operationally necessary.
- Define thresholds, window lengths, expiry and store-outage behaviour in a separate approved change before enabling enforcement.

This is a design recommendation only. No rate limiter, external storage dependency, IP block policy, or new environment variable is activated by this PR change.
