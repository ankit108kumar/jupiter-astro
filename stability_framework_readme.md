# JupiterAstro Stability Framework

**Purpose:** This document is the mandatory pre-change reference for work in this repository. Read it before planning, editing, reviewing, or deploying any change. Its purpose is to preserve the currently working system, prevent cross-feature regressions, and make changes traceable.

**Repository:** `ankit108kumar/jupiter-astro`  
**Baseline branch:** `main`  
**Baseline commit reviewed:** `196ae4855ca567f6c6856ea1459340c96b47ac6a` (26 Dec 2026)  
**Documentation branch:** `docs/stability-framework-readme-20261226`  
**Status:** Documentation-only baseline. No application code was changed as part of this audit.

> The owner reports that the current production version is working properly and is stable. Treat that as the operational baseline. Do not interpret a successful source inspection as proof of a fresh production runtime test.

---

## 1. Mandatory change protocol

Before every change:

1. Read this file in full.
2. Confirm the repository, branch, current HEAD SHA, and working-tree/branch status. Do not assume the previously reviewed SHA is still current.
3. Read the latest versions of every affected file and its direct dependencies. Do not patch from old snippets, prior assistant responses, or remembered line numbers.
4. Read the applicable repository instructions, especially `AGENTS.md`. It currently warns that this project uses a breaking Next.js version and requires consulting the installed version's documentation before writing code that depends on Next.js APIs.
5. Map the requested change to its owning feature, entry point, data flow, authentication boundary, and dependent features.
6. Record expected behaviour before editing. Identify what must remain unchanged.
7. Prefer the smallest isolated patch. Do not refactor unrelated code, rename public interfaces, change storage architecture, or update dependencies as part of an unrelated task.
8. Make changes on a dedicated branch. Do not commit directly to `main` unless explicitly requested.
9. Run the checks that actually exist in the repository. Add focused tests where feasible; do not claim a test passed if it was not run.
10. Review the final diff for unintended changes, compatibility, security, and regressions. Report exact files changed, checks run, results, and any remaining manual/deployment steps.
11. Do not deploy or alter external services without explicit approval and a verified rollout plan.

If a request conflicts with this framework, stop and explain the conflict before editing.

## 2. Repository identity and technology baseline

This is the **`jupiter-astro`** repository. Do not confuse it with the separate `new-jupiterastroin` Cloudflare Worker/D1/R2 website repository.

Observed baseline:

- Next.js application scaffold, using **Next.js 16.2.6**, React 19.2.4 and TypeScript 5 as declared in `package.json`.
- Vercel-oriented project configuration and API route convention under `api/` (for example, `api/geocode.js` and `api/saved-records.js`).
- A substantial standalone HTML research workspace is served from `public/8a9K79m85R0t2B7x6C7p48n8V16d0J85.html`.
- The workspace loads many independent browser scripts and styles from `public/`, including Firebase/account modules and feature-specific `window/` modules.
- Google Sheets is used as a remote data store for saved Kundali profiles and the email allowlist/activity log, through a Google Apps Script Web App.
- Firebase Authentication supplies browser sessions. The current account allowlist check is implemented separately through the Apps Script `verifyEmail` route.
- Browser-side localStorage is used for caches, recent-chart history and UI state. These are not interchangeable with the authoritative remote saved-profile store.

Do not migrate this architecture to Cloudflare, introduce another authentication provider, add a database, or replace the static workspace unless a separate explicit project decision authorizes it.

## 3. Main workspace and feature boundaries

### Main entry point

`public/8a9K79m85R0t2B7x6C7p48n8V16d0J85.html`

This is the main Kundali research workspace and a large integration surface. It contains chart forms, chart generation, analysis and popup logic, Google Sheets profile binding, autocomplete, and feature integration. It also loads separate scripts/styles for Dasha, Lal Kitab, transit, birth-chart analysis, degree return, astrologer notes, library, lagna analysis, saved-records panel and save-event UI.

**Guardrail:** Treat this HTML as a high-regression-risk integration file. Do not reformat or rewrite the whole file to make a small change. Preserve script order, element IDs, selectors, global function contracts, event names and data attributes unless the change explicitly requires a coordinated update.

### Feature modules observed in the workspace

The HTML references, among others:

- `/Firebase.js`, `/Account.js`, `/Email Verification.js`: authentication/session, account dialog and allowlist-gated login/signup/reset.
- `/window/saved-records-panel.js`: Saved Records sidebar and local recent-chart history.
- `/window/save-event-ui.js`: save-event UI.
- `/detailed-dasha-overview.js` and `/window/transit-timeline.js`: Dasha/transit views.
- `/window/lal-kitab-analysis.js` and `/window/lal-kitab-reverse-search.js`: Lal Kitab analysis.
- `/window/birth-chart-analysis.js`, `/window/degree-return-engine.js`, `/window/degree-return.js`, `/window/astrologer-notes.js`, `/window/library-window.js`, `/window/library-preview.js`, `/window/library-drive.js`, `/window/lagna-analysis.js`: separate analysis/library modules.
- `/ja-info-toast.js`: shared notification controller.
- `/1a811i6bvX4980QzT12s.js`: floating assistant client script.

This list is based on script references in the reviewed workspace, not a claim that it is a complete repository file inventory.

## 4. Authentication and authorization invariants

### Existing identity flow

- `public/Firebase.js` initializes Firebase Auth and exposes the Firebase Auth instance as `window.firebaseAuth`.
- The actual Firebase user is available as `window.firebaseAuth.currentUser`; `window.jaAuthUser` is also published as the current user or `null`.
- `window.jaAuthReady` resolves after the first auth-state observation.
- `ja-auth-state-changed` is dispatched with `detail.user`.
- `public/Email Verification.js` checks the email against the Apps Script `verifyEmail` allowlist before enabling sign-in, sign-up or password-reset submission.
- `lib/server-auth.js` independently verifies the Firebase ID token, requires `emailVerified === true), and checks the allowlist through `isAuthorizedEmail` in `verifyFirebaseUser()`.
- `verifyFirebaseSession()` is a different, feature-only token check and does **not** perform the allowlist/verified-email checks. Do not substitute it for `verifyFirebaseUser()` where the existing protected-account policy is required.

### Non-negotiable rules

1. Do not weaken or bypass the allowlist.
2. Do not treat a browser flag, localStorage value, email text field, or `window.jaAuthUser` supplied by the client as proof of identity.
3. On the server, derive the identity from a verified Firebase ID token.
4. For authenticated saved-profile ownership, use the verified, normalized email returned by the existing allowlist-enforcing server authentication path.
5. An authenticated user is not automatically the owner of every saved record. Ownership is a record-level check.
6. If a request supplies a bearer token and it is invalid, reject it. Do not silently downgrade it to anonymous access.
7. Do not alter Firebase configuration, login persistence, account creation, email verification, password reset, logout, or auth activity logging as collateral changes.

## 5. Saved Kundali records: existing architecture

### Remote records

- The Google Sheet is the authoritative store for saved Kundali profiles.
- The browser workspace currently defines `WEB_APP_URL` and directly calls the Apps Script endpoint for reads, saves, updates and post-save ID discovery.
- The existing browser save/update calls use `mode: 'no-cors'`; this prevents the browser from inspecting the actual response. This is a known integration limitation to address only through a coordinated migration.
- `api/saved-records.js` currently supports **GET only**, calls `verifyFirebaseUser(req)`, fetches the Apps Script dataset, normalizes it and responds as `{ records, count }`.
- The workspace's current `fetchSavedProfiles()` expects a **bare array** from the direct Apps Script GET and returns an array to its consumers. It is used by autocomplete and the Saved Records panel. Preserve this public function contract unless all callers are deliberately migrated together.
- The current API normalizer does not yet return an owner field. Do not assume the endpoint already enforces per-record ownership.

### Local recent-chart history (must remain separate)

In `public/window/saved-records-panel.js`:

- Recent opened charts are stored locally under `ja_recent_opened_charts:<identity>`.
- The identity key is currently the authenticated user's UID or email.
- The list is capped at `MAX_RECENT_CHARTS = 50).
- Reopening a recent chart dispatches `ja-open-recent-chart`; the main workspace repopulates the chart form and regenerates it.
- This history is not the remote Google Sheets saved-profile collection.

**Do not migrate local recent history to the API or Google Sheets.** Do not make local history a source of ownership authority. A recent item may carry a remote record ID for convenience, but that ID or local metadata must never grant update permission.

### Saved Records panel behaviour to preserve

- The panel reuses `window.fetchSavedProfiles()` rather than owning a second remote fetch/cache implementation.
- Signed-in users currently have recent-opened history as the default unfiltered view; search/tag filtering operates over saved records.
- The panel listens to `ja-auth-state-changed`, restores user-specific recent history and manages panel visibility.
- The panel currently requires authentication to open/load. If anonymous shared-record browsing is introduced, change only the necessary access and default-view logic; preserve signed-in recent-history behaviour, search, tags, layout, resizing and keyboard interactions.

## 6. Saved-record ownership design (approved target; not yet implemented)

Column L is the fixed ownership column. Use its **position (12)**, not its header text, because the header may contain trailing spaces.

| Column L value | Meaning |
|---|---|
| Normalized verified email | Private record owned by that authenticated email |
| `ALL` | Shared record, viewable by everyone, including anonymous visitors |
| Blank legacy value | Treat as `ALL` for backward compatibility |

Access policy:

| Actor | Retrieve | Update existing record |
|---|---|---|
| Anonymous visitor | `ALL` and blank legacy records only | No |
| Authenticated allowlisted user | Their own email-owned records + `ALL` + blank legacy records | Only their own email-owned records |
| Different authenticated user | Shared records and their own records, never another user's private records | No |
| Admin | No extra privilege is implied by ordinary allowlisting | Shared-record administration only if an existing trusted admin capability is independently verified |

Additional invariants:

- Server assigns Column L. Never trust an owner value supplied by the browser.
- Authenticated save: server writes the normalized verified email.
- Anonymous save: server writes `ALL`.
- A blank legacy owner is interpreted as `ALL`, but ordinary users must not gain update/delete rights over it.
- The browser may use owner metadata to show/disable controls, but the API and Apps Script boundary must enforce the same rule.
- IP address is supplementary abuse/audit metadata, never an ownership identity.
- Anonymous saves require server-side abuse/rate protection.
- Do not add a new database or paid service for this feature.

## 7. Critical integration gap: migration must be coordinated

The current workspace still calls Apps Script directly for saved-profile retrieval, save, update and post-save ID lookup. The Vercel API is not yet the complete replacement path. Therefore:

**Do not lock down public Apps Script chart retrieval before the workspace has been migrated and verified.** Doing so would break the current workspace's reads/autocomplete and post-save ID discovery.

The intended safe end state is:

1. Browser calls the same-origin Vercel API for saved-record reads and writes.
2. The API applies optional-auth semantics: no Authorization header means anonymous; a supplied invalid token is rejected; a valid token is verified through the existing allowlist-enforcing helper.
3. The API filters GET results by the access matrix.
4. The API derives owner from verified identity or anonymous status.
5. The API authenticates its server-to-server Apps Script requests using a secret that is never exposed in browser code or URL.
6. Apps Script preserves the existing `verifyEmail` route and the `logEvent` POST branch, then authenticates server-originated chart operations.
7. Apps Script writes owner to L while preserving K; ordinary update continues to write B:J only and must not overwrite owner.
8. Browser adapts the API's `{ records, count }` response to the existing array-returning `fetchSavedProfiles()` contract, or migrates all callers in one reviewed change.
9. Save response returns the actual generated ID; do not discover the ID by publicly rereading the entire sheet or matching name/DOB/TOB/POB.
10. The browser UI receives owner metadata and disables Update for shared/other-owner/legacy records. Server authorization remains decisive.

### Apps Script compatibility

The previously supplied Apps Script source has a `doPost(e)` activity-logging branch (`action === 'logEvent'`) and a `doGet(e)` `verifyEmail` route. Both are dependencies of the existing account system and must be preserved.

Do not put a new server-secret check before the existing `logEvent` branch unless the browser activity logger is migrated at the same time. Do not remove or change `verifyEmail` without coordinating `server-auth.js` and the browser email verification module.

Apps Script request headers should not be assumed to be available as general incoming headers. If using server-to-server authentication, use a signed POST body (for example, timestamp + nonce + HMAC) and validate it in Apps Script using a Script Property secret. Implement replay protection and compare signatures safely. Keep the secret only in server environment configuration and Apps Script Script Properties.

**External deployment check:** The Apps Script source previously supplied in conversation is not itself a live deployment verification. Before changing or deploying it, confirm that the active deployed script matches the source being edited.

## 8. Cache and session isolation rules

The current browser profile cache is a single global key, `ja_saved_profiles_cache`, plus an in-memory cache. That is insufficient for a mixed public/private result set.

When ownership-aware access is implemented:

- Use separate cache namespaces for public data and each authenticated UID, e.g. `ja_saved_profiles_cache:public` and `ja_saved_profiles_cache:user:<uid>`.
- Cache is a performance layer only, never an authorization boundary.
- Never show private cached records after sign-out, auth failure, or account switch.
- Clear or invalidate in-memory profile state on identity transition.
- Protect against stale in-flight requests: a response started for user A must be discarded if the active identity changes to user B or anonymous before it resolves.
- Preserve the 15-minute refresh cadence unless performance evidence supports a change.
- Preserve existing `unknownCount` handling and any response metadata consumed elsewhere.
- Ensure API responses remain private/no-store and vary appropriately by Authorization.

Do not assume `window.jaAuthUser` is a Firebase SDK user object. In this repository it is published as the current Firebase user by `Firebase.js`, but token retrieval should use the actual current Firebase user instance from `window.firebaseAuth.currentUser` and its `getIdToken()` method.

## 9. Data layout and backward compatibility

The current chart row uses:

- A: generated record ID
- B:J: existing profile/chart fields (name, DOB, TOB, POB, latitude, longitude, timezone, tags, description)
- K: preserve as blank/unused unless the live sheet proves otherwise
- L: owner/access

When writing a new row, preserve all existing column positions and write owner at L, leaving K intact/blank. When updating a row, write only B:J. Do not rewrite the whole row and accidentally erase ID, K, or L.

Legacy blank L values are shared for retrieval, but are not user-owned. Do not perform an unsolicited bulk migration or assign old records to a guessed owner.

## 10. Validation and test matrix for ownership work

Before release, verify at minimum:

### Authentication
- No Authorization header: anonymous read/save path.
- Valid verified allowlisted Firebase token: authenticated path.
- Valid Firebase token for unverified email: denied.
- Valid Firebase token for non-allowlisted email: denied.
- Malformed/expired token supplied: denied, not anonymous fallback.
- Auth service unavailable: fail closed for authenticated access.

### Retrieval
- Anonymous sees only `ALL` and blank legacy rows.
- User A sees A-owned + `ALL` + blank legacy rows.
- User B sees B-owned + `ALL` + blank legacy rows.
- User A never sees B's private rows.
- Owner values are normalized consistently.

### Writes
- Anonymous save is assigned `ALL` server-side even if browser submits a forged owner.
- Authenticated save is assigned the verified email server-side even if browser submits a different owner.
- Owner can update own record.
- Another user cannot update it.
- Anonymous cannot update any existing record.
- Shared and blank legacy records cannot be updated by ordinary users.
- Update preserves Column L and existing ID.
- Save returns the exact ID generated by Apps Script only after a confirmed successful write.

### UI and local behaviour
- Owner sees Update enabled only for own records.
- Shared/other-owner/legacy records are view-only for ordinary users.
- Anonymous panel shows shared records by default.
- Signed-in panel retains recent-opened default and existing search/tag behaviour.
- Local recent history remains per-user, local-only and capped at 50.
- Opening a recent chart continues to regenerate the chart from its saved inputs.
- Account switching cannot leak prior user's records or cache.
- Existing autocomplete, chart generation, save confirmation and update confirmation remain functional.

### Regression and delivery
- Existing login, allowlist, verification, password reset, logout and `logEvent` still work.
- Existing chart creation and analysis features remain unaffected.
- Test the complete browser → API → Apps Script → Google Sheet → API → browser flow.
- Verify production only after a staged rollout; a successful build alone does not prove the data-access policy works.

The current `package.json` exposes `dev`, `build`, `start` and `lint`; no dedicated test script was observed in that file. Check the latest repository before relying on this statement.

## 11. Scope-control rules

- No unrelated UI redesign, CSS cleanup, formatting sweep, dependency upgrade, authentication rewrite, storage migration, or API renaming.
- No modification to the separate `new-jupiterastroin` repository as part of this project.
- Do not remove or replace current features merely because they are not central to the requested change.
- Preserve existing IDs, DOM selectors, custom event names, global functions, request payload fields and storage keys unless a coordinated migration is required.
- If an existing behaviour is unclear, inspect its callers and consumers before changing it.
- Prefer additive, backwards-compatible changes and staged deployment.
- Never claim a write, test, deployment, or live Apps Script change succeeded without direct confirmation from the relevant tool/runtime.

## 12. Baseline files reviewed

The following files were inspected on `main` at the baseline commit above:

| File | Observed role |
|---|---|
| `AGENTS.md` | Repository-specific Next.js instructions |
| `package.json` | Framework, dependencies and scripts |
| `public/8a9K79m85R0t2B7x6C7p48n8V16d0J85.html` | Main research workspace and current direct Sheets integration |
| `public/Firebase.js` | Firebase initialization, auth state and global user publication |
| `public/Account.js` | Account dialog, signup/sign-in/logout |
| `public/Email Verification.js` | Allowlist check and activity logging |
| `public/window/saved-records-panel.js` | Saved Records UI and local recent history |
| `api/saved-records.js` | Existing authenticated GET API |
| `lib/server-auth.js` | Firebase token, verified-email and allowlist verification |
| `api/geocode.js` | Example same-origin API route |
| `.gitignore` | Ignored files and environment configuration |

The repository is larger than this focused audit. This is an architecture and change-safety baseline for the affected workspace/auth/saved-records system, not a claim that every file in the repository has been exhaustively reviewed.

---

## 13. Change record

- **26 Dec 2026:** Initial stability framework created after read-only inspection of the main workspace, saved-record panel, Firebase/account/allowlist modules, saved-record API and server-auth helper. No application source code was modified.
