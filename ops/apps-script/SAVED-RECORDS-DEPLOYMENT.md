# Saved Records ownership and Apps Script cutover

## Status and provenance

This implementation moves browser Saved Records traffic to the same-origin Vercel API and introduces signed server-to-server requests to Apps Script.

`ops/apps-script/SavedRecords.gs` is based on the source snapshot supplied on 26 December 2026. It is **not verified against the currently deployed Apps Script project**. Before replacing any live Apps Script source, compare the deployed project with this file and merge any changes made since the supplied snapshot. Back up the current deployment first.

No Apps Script deployment or Script Property change is performed by this repository change.

## Single administrator configuration

The four administrator identities are defined only in `lib/admin-access.js`. Knowledge Studio and Saved Records import that shared configuration. Apps Script does not maintain a second email list: the Vercel API verifies the Firebase ID token and verified email using the same identity-verification pattern as Knowledge Studio, derives the admin flag with `isAdminEmail()`, and signs that actor claim. No separate `verifyEmail` lookup is used to determine the Saved Records administrator role; the existing `verifyEmail` route remains available for its other callers.

An Apps Script request without a valid HMAC signature is not a trusted application request.

## Ownership policy

Column L (position 12) is the ownership field. Column K is left untouched.

| Column L | Meaning |
| --- | --- |
| Verified email, normalized | Private record |
| `ALL` | Shared record |
| Blank legacy value | Shared record, treated as `ALL` |

- Anonymous visitors read shared and blank legacy records only.
- An authenticated signed-in user reads shared records and records owned by their verified email.
- A regular user updates only their own private records.
- Administrators read and update every record, including other users' private records and shared/legacy records.
- New records created by administrators are assigned `ALL`.
- New records created by regular signed-in users are assigned their verified email.
- New records created through the signed API are assigned `ALL` for administrators, the verified email for regular signed-in users, and `ALL` for anonymous users (anonymous saves are rate-limited by Apps Script cache; default: 5 saves per IP per 10 minutes; configurable with Script Properties).
- Legacy unsigned saves remain compatible during migration and are explicitly assigned `ALL`, because those callers do not provide a trusted owner identity. Legacy updates continue to write B:J only and preserve Column L.
- Updates write columns B:J only. The existing ID in A and owner in L are preserved.
- Browser-supplied owner values are ignored. Apps Script derives ownership from the signed actor.

## Vercel environment variables

Required:

- `SAVED_RECORDS_HMAC_SECRET`: a randomly generated secret of at least 32 characters. Use the exact same value in Vercel and Apps Script Script Properties. Do not commit it or expose it in browser code.

Optional:

- `SAVED_RECORDS_APPS_SCRIPT_URL`: override the current Apps Script Web App URL. If omitted, the existing URL is used.

The existing Firebase configuration and `lib/server-auth.js` remain in use. When an Authorization bearer token is supplied, the API verifies the Firebase identity and requires a verified email, then derives the administrator role from the shared Knowledge Studio administrator list. A request without a token is treated as anonymous; a malformed or invalid supplied token is rejected rather than downgraded to anonymous. The existing login interface and its behaviour are not modified by this change.

## Apps Script Script Properties

Set these in the Apps Script project (Project Settings → Script Properties):

| Property | Initial value | Cutover value |
| --- | --- | --- |
| `SAVED_RECORDS_HMAC_SECRET` | Same secret as Vercel | Keep |
| `SAVED_RECORDS_LEGACY_PUBLIC_READS_ENABLED` | `true` | Set to `false` after browser migration is verified |
| `SAVED_RECORDS_LEGACY_WRITES_ENABLED` | `true` | Set to `false` after browser migration is verified |
| `SAVED_RECORDS_ANON_SAVE_LIMIT` | Optional; default `5` | Tune only if required |
| `SAVED_RECORDS_ANON_SAVE_WINDOW_SECONDS` | Optional; default `600` | Tune only if required |

The legacy flags intentionally default to compatibility mode so the Apps Script source can be deployed before the website is switched. Do not leave public legacy reads enabled after the new browser flow is live.

## Coordinated deployment sequence

1. **Back up and inspect Apps Script.** Verify the active deployed source and all existing callers. The supplied source snapshot may be older than the live project.
2. **Deploy the compatible Apps Script version.** Merge `ops/apps-script/SavedRecords.gs` with any live-only changes, set the HMAC secret, deploy a new Web App version, and initially leave both legacy flags set to `true`.
3. **Configure Vercel.** Add the same `SAVED_RECORDS_HMAC_SECRET` to the relevant Vercel environments. Confirm the Apps Script URL if it differs from the default.
4. **Deploy the website/API change.** The workspace now calls `/api/saved-records` for list, save and update. It no longer calls the public Apps Script read route or uses `no-cors` writes.
5. **Verify ownership before lockdown.** Test anonymous, two distinct ordinary users, and each administrator role. Verify that user A cannot see or update user B's private record; ordinary users cannot update shared/legacy records; administrators can edit all records; admin-created records are `ALL`; and Column K is unchanged.
6. **Lock down legacy access.** Set both legacy flags to `false`. Confirm the public default Apps Script GET is rejected, direct legacy chart writes are rejected, signed API operations still work, and the existing `verifyEmail` GET and `logEvent` POST routes still work.
7. **Monitor and retain rollback material.** Keep the prior Apps Script deployment version and the prior website deployment available until the new flow is stable.

Do not skip the legacy lockdown step: while the public legacy read flag is `true`, direct Apps Script GET can still expose the full saved-record sheet. While the legacy write flag is `true`, the old unsigned browser write path remains accepted.

## Signed request protocol

Vercel sends an Apps Script POST envelope containing:

- `action: "savedRecordsProxy"`
- millisecond timestamp
- one-time UUID nonce
- payload (operation, server-derived actor, and validated record fields)
- HMAC-SHA256 signature

The signature is computed over:

```text
timestamp + "\n" + nonce + "\n" + JSON.stringify(payload)
```

Apps Script checks the timestamp window, validates the signature against the Script Property secret, and rejects replayed nonces using Script Cache. The nonce is consumed under the existing Apps Script script lock.

The existing `verifyEmail` GET route and `logEvent` POST branch are preserved. The new signed route is handled after the `logEvent` branch so activity logging remains compatible.

## Browser cache and local recent history

- Remote records use separate cache keys: `ja_saved_profiles_cache:public` and `ja_saved_profiles_cache:user:<uid>`.
- The legacy global `ja_saved_profiles_cache` is removed and never read.
- In-flight responses are discarded when the Firebase identity changes.
- Authentication failures clear the active identity's cache; transient failures may use only that same identity's cache.
- The existing 15-minute refresh interval remains.
- Local recent-chart history remains under `ja_recent_opened_charts:<identity>`, capped at 50 entries. It remains local convenience history, not an ownership authority.

## Tests

Run:

```bash
npm run test:saved-records
npm run lint
npm run build
```

The unit tests cover the pure ownership matrix. Browser integration and Apps Script deployment checks must also be completed using the matrix above; unit tests alone do not prove the live deployment is protected.
