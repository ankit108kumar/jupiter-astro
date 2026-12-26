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

`package.json` exposes `dev`, `build`, `start` and `lint`; no dedicated `test` script was observed. However, the repository does contain a Playwright live-regression spec and GitHub Actions workflow. The workflow installs Playwright at runtime and is not wired to `npm test`.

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


## 14. Additional application surfaces and API ownership

**Scope note:** The Next.js App Router pages under `app/` are intentionally excluded from this stability inventory, as requested. Do not treat the existence of those routes as evidence that their behaviour was audited. The static research workspace, its browser modules, the `api/` serverless functions, and their external integrations remain in scope.

### 14.1 API route inventory

The following serverless routes were present in `api/` on the reviewed `main` tree:

| Route | Method / access observed in source | Responsibility and guardrails |
|---|---|---|
| `api/saved-records.js` | Existing authenticated GET; see Sections 5–10 | Saved Kundali record retrieval. Ownership-aware GET/POST remains a proposed design, not implemented. |
| `api/geocode.js` | Inspect latest source before changing | Geocoding/place lookup used by the workspace. Preserve its request/response contract and provider-key boundary. |
| `api/dasha-overview.js` | POST only; `verifyFirebaseSession`; no-store/private; Vary Authorization | Builds the detailed Vimshottari MD–AD–PD timeline from supplied Mahadasha rows and D1/D9 placement/lordship maps. Validates 1–10 MD rows, year length 360–370 days, allowed lords, positive period lengths up to 20 years, and placement strings up to 120 characters. Generates nine ADs per MD and nine PDs per AD, sequence numbers referenced to the first MD, then sorts rows by start timestamp. This is authenticated-session access, not the allowlist-enforcing `verifyFirebaseUser` policy. |
| `api/gemini.js` | POST only; `verifyFirebaseSession`; requires `GEMINI_API_KEY` | Jupiter AI proxy. Performs keyword-based astrology relevance classification, records request/unknown-question counts through `lib/gemini-usage`, caps message length at 10,000 characters and serialized page context at 50,000 characters, and calls the configured Gemini model (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`). Preserve response fields `success`, `answer`, `model`, `unknownCount`, and `requestCount` as applicable. Review rate/abuse controls and prompt/context handling before changing this endpoint. |
| `api/knowledge.js` | GET for `catalog`, `read`, `history`; POST for `save`, `restore`; requires Knowledge Studio admin | Private CMS API backed by GitHub Contents API. Always no-store and Vary Authorization. See Section 16. |
| `api/drive.js` | GET only; `verifyFirebaseSession`; actions `list`, `download`, `status`, `convert-docx` | Authenticated, read-only Google Drive Library access and DOCX conversion. See Section 15. |
| `api/timezone.js` | GET only; source does not invoke Firebase authentication | Calls Google Time Zone API using `GOOGLE_MAPS_API_KEY` and supplied latitude, longitude and timestamp. Treat as a public-key-protected provider proxy: validate inputs, preserve provider-key secrecy, inspect quota/abuse exposure, and preserve timezone response semantics. |
| `api/dropbox.js` | **Not present in the reviewed recursive `main` tree** | The Dropbox browser connector and setup guide expect `/api/dropbox`. This is a verified source/tree discrepancy, not proof of production failure. Before relying on Dropbox, locate the actual deployed handler or restore/document the missing route. Do not invent an implementation or assume the endpoint exists because the guide describes it. |

**Authentication distinction is intentional and must remain explicit:**

- `verifyFirebaseSession` checks for a valid Firebase session and is used by Drive, Dasha Overview and Gemini. It does not enforce the verified-email + allowlist policy.
- `verifyFirebaseUser` can enforce verified email and allowlisting; Saved Records uses the allowlist-enforcing path, while Knowledge Studio calls it with `requireAuthorizedEmail: false` and then applies its own explicit CMS-admin email allowlist.
- The timezone route currently has no Firebase session check.
- Never silently replace one policy with another. For each API change, document the exact required identity, authorization rule, method, input validation, output schema, cache headers, upstream service and error mapping.

### 14.2 Shared server libraries and dependencies

- `lib/server-auth.js`: Firebase ID-token/session verification and allowlist integration. It is a security boundary; read it before changing any protected API.
- `lib/gemini-usage.js`: server-side Gemini usage and unknown-question counters; inspect its persistence and failure behaviour before changing Gemini request flow.
- `lib/knowledge-cms.js`: CMS admin policy, dataset allowlist, GitHub configuration, GitHub REST wrapper and revision-aware file read/write. Details in Section 16.
- `api/drive.js` contains the Google service-account token cache, Drive API calls, folder-boundary validation, shortcut handling, native Google Workspace export mapping, file streaming and Gotenberg conversion proxy. Keep these boundaries together when changing Drive preview behaviour.

For every shared library, record its direct importers and callers before editing. A helper's behaviour may affect more than one route.

## 15. Library subsystem: Google Drive, Dropbox, previews and converter

### 15.1 Library window and provider orchestration

The Library is not a single script. Its observed browser modules include:

- `public/window/library-window.js`: creates and manages the Library window, sidebar/provider selection, selected-file handoff, login prompt, Firebase auth readiness, open/close/minimize/maximize, drag/fullscreen behaviour, and Dropbox OAuth-return handling.
- `public/window/library-drive.js`: Google Drive folder navigation, pagination, search/filter/sort, row selection, refresh, retry and IndexedDB cache interaction.
- `public/window/library-dropbox.js`: Dropbox provider UI, OAuth connect, status, folder listing, pagination, selection, preview handoff and disconnect.
- `public/window/library-preview.js`: shared file preview and search engine for PDF, DOCX, spreadsheet, PowerPoint, images, text and remote/open-in-provider files.
- Matching stylesheets: `library-window.css`, `library-drive.css`, `library-preview.css`.
- `library-app.html`, `library-app-sw.js`, and `library-app.webmanifest` form a separate Library-app/PWA surface. Their install/cache behaviour has not been runtime-audited here.

**Change guardrails:** Preserve the provider interface and selected-file descriptor contract between the provider modules and `JupiterReferenceLibrary`. A change to the previewer can affect both Drive and Dropbox. Check both providers and all supported file types before release.

### 15.2 Google Drive

Observed server-side rules in `api/drive.js`:

- Requires an authenticated Firebase session and a Google service account configured with Drive read-only scope.
- The configured root folder ID is a server-side boundary. Folder and file access is checked by walking parent folders, with a maximum traversal depth of 30 and cycle detection.
- Listing supports shared drives, returns pages of up to 100 files and validates folder IDs/page tokens.
- Downloads validate file IDs and enforce the configured Library root. Shortcuts are resolved and their targets are independently checked against the same root.
- Native Google Docs, Sheets and Slides are exported to DOCX, XLSX and PPTX; Google Drawings export to PDF. Other files are streamed from Drive.
- Files with download disabled are rejected. Native Workspace export size failures are mapped to a user-facing 413 response.
- Responses use private/no-store and content-type protections. Binary downloads are streamed rather than buffered.
- Service-account access token is cached in memory with a refresh margin and in-flight token request deduplication.
- The optional DOCX-to-PDF route downloads the source from the allowed Library folder, limits source DOCX size to 50 MB, calls the private HTTPS Gotenberg service with Basic Auth and a 240-second timeout, then streams PDF output.

Browser-side `library-drive.js` uses IndexedDB for folder-list and opened-file caches with a documented seven-day TTL. It supports cached-first display, background refresh, abortable requests, request serials to reject stale responses, folder breadcrumbs, paging, filters and sorting. The cache is local convenience only; it must never bypass the server's root-folder checks or Firebase session.

**Drive regression checks:** authenticated and expired sessions; root folder and nested folders; outside-root folder/file rejection; shortcuts whose target is inside/outside the root; shared-drive files; pagination; native Google Workspace exports; no-download permission; large export; stream interruption; missing/invalid service-account credentials; account switching; cache clear/expiry; and preview handoff.

### 15.3 Dropbox — source inconsistency requiring resolution

The browser module calls `/api/dropbox` with actions including `connect`, `status`, `list` and `disconnect`, sends a Firebase bearer token, expects an authorization URL and paginated entries/cursor, and describes itself as read-only. The setup guide specifies an OAuth authorization-code flow with offline refresh access, per-Firebase-user encrypted refresh tokens in Firestore, AES-256-GCM encryption, and read-only Dropbox scopes (`files.metadata.read`, `files.content.read`).

However, the recursive `main` tree inspected for this update contains no `api/dropbox.js` or other Dropbox API route under `api/`. The setup guide's registered redirect URI is `https://jupiterastrology108.com/api/dropbox`. This mismatch must be treated as **needs investigation**:

1. Identify whether a route exists outside the checked-in `api/` tree, in a deployment rewrite, or in the live Vercel deployment.
2. If no handler exists, the connector is incomplete in this branch even though browser UI and setup documentation exist.
3. Verify Firestore token document ownership, encryption key lifecycle, OAuth state validation, CSRF/replay protection, token refresh/revocation, and disconnect deletion semantics before enabling it.
4. Confirm the backend enforces read-only scopes and never returns refresh tokens or app secrets to the browser.
5. Verify the exact OAuth callback host and redirect URI against production configuration.

Do not mark Dropbox as operational until the actual backend and live OAuth callback have been inspected and tested.

### 15.4 Preview engine

`library-preview.js` is a large shared rendering subsystem. Its observed responsibilities include:

- Dynamic loading of preview libraries and format detection.
- Search/highlight across DOM text, PDF pages, spreadsheet cells and PowerPoint slide text.
- PDF rendering, page layout, zoom, scroll modes, page navigation and cleanup/cancellation.
- DOCX HTML rendering with `docx-preview`, DOCX font extraction and fallback handling, optional Windows local-font access, and DOCX-to-PDF conversion.
- Spreadsheet, PowerPoint, image, text and media rendering.
- SVG sanitization and preview error handling.

Treat it as high-regression-risk. Do not perform broad refactors or change third-party library loading, PDF page lifecycle, document font handling or preview cache keys as collateral work. Regression matrix must include representative file fixtures for each supported format, long documents, search navigation, zoom, close/reopen, rapid file switching, failed render and cleanup.

### 15.5 DOCX converter service

The converter is a separate Docker/Gotenberg 9 service, not a Vercel-installed LibreOffice binary:

- Build files: `ops/docx-converter/Dockerfile`, `compose.yaml`, `.env.example`, and optional private `fonts/` build input.
- Compose enables Gotenberg Basic Authentication, uses 240-second API timeout, 45-second startup timeouts, LibreOffice restart after 10 jobs, and exposes port 3000. The deployment host/reverse proxy must provide HTTPS and must not expose an unauthenticated service.
- Dockerfile adds redistributable fonts for Office-compatible typography, common Latin families, Unicode/specialist scripts and Indian scripts. The optional custom font directory is for fonts that the operator is licensed to install; proprietary font binaries must not be committed.
- Public setup guides: `public/window/docs/DOCX-CONVERTER-SETUP.md` and `DOCX-CONVERTER-LICENSED-FONTS.md`.
- Vercel secrets: `DOCX_PDF_CONVERTER_URL`, `DOCX_PDF_CONVERTER_USERNAME`, `DOCX_PDF_CONVERTER_PASSWORD`. Converter-host variables: `GOTENBERG_USERNAME`, `GOTENBERG_PASSWORD`.
- DOCX→HTML is browser-side; DOCX→PDF is server-proxied through Drive API and Gotenberg. These are separate paths with different font fidelity and failure modes.
- Converted PDF cache is in browser IndexedDB for seven days, keyed by Drive file ID and modification time.

Do not add font binaries to the repository without redistribution rights. Do not put converter credentials in public files. Before upgrading Gotenberg/LibreOffice or font packages, test Indic scripts, embedded images/tables, page breaks, headers/footers, complex documents, and PDF output size/time.

## 16. Knowledge Studio / reference-data CMS

### Components and data ownership

- UI: `public/knowledge-studio.html`, `public/knowledge-studio.js`, `public/knowledge-studio.css`.
- API: `api/knowledge.js`.
- Shared server logic: `lib/knowledge-cms.js`.
- Setup: `ops/KNOWLEDGE-STUDIO-SETUP.md`.
- The page is a static HTML/CSS/JS page in `public/`; it does not require a separate frontend application.
- The browser script contains an admin email set to decide whether to expose the UI. This is presentation gating only. The API independently verifies a Firebase token and applies its own server-side CMS admin allowlist. The two allowlists must be kept synchronized; the browser list is not a security boundary.
- Server-side `requireKnowledgeAdmin` uses `verifyFirebaseUser(req, { requireAuthorizedEmail: false })`, then checks the normalized email against `CMS_ADMINS`. This is a distinct admin policy from the ordinary application email allowlist.

### Dataset catalog

The current catalog in `lib/knowledge-cms.js` includes 16 JSON reference datasets plus one Markdown reference file (17 catalog entries total), covering transit results, divisional chart descriptions, house significations, Lal Kitab rules/remedies/Varshphal, Moon Nakshatra transit matrix, Nakshatra deity stories, Panchang reference, planetary signification references, and transit interpretation datasets.

The catalog intentionally excludes `public/data/Planetary Transit correction v4.json` and the geographic database. Do not add these large/special-purpose datasets to CMS without reviewing their consumers, size, generation/update process and deployment implications.

### API contract and safeguards

- `catalog`: GET; returns the configured branch and public metadata for the fixed dataset allowlist.
- `read`: GET; reads one allowlisted dataset from GitHub and returns content, blob SHA, HTML URL and branch.
- `history`: GET; fetches up to 30 commits for that dataset path and formats revision metadata.
- `save`: POST; accepts dataset ID, content, SHA and optional message; content must be a string and no larger than 450 KB. JSON must parse, retain root array/object type, preserve every existing field and nested data type, and cannot remove existing keys. The current blob SHA is rechecked to prevent overwriting a newer revision.
- `restore`: POST; reads a selected historical commit and writes that content as a **new** commit based on the current file SHA. It does not rewrite Git history.
- API responses are no-store, vary by Authorization and include nosniff protection. GitHub Contents API uses `GITHUB_TOKEN` (or `GH_TOKEN`), with optional `GITHUB_REPOSITORY` and `GITHUB_BRANCH` overrides.
- Each save/restore produces a GitHub commit attributed by the server-side CMS logic; commit message includes the editor email.

### CMS change guardrails

- Never expose the GitHub token to browser code.
- Do not weaken the server-side CMS admin check because the UI link is hidden.
- Keep the dataset catalog allowlisted; never accept arbitrary repository paths from the browser.
- Preserve blob-SHA optimistic concurrency and the existing JSON schema/type validation.
- Restore must remain a new commit, not a force-push or history rewrite.
- Test catalog/read/history/save/restore for both JSON and Markdown, stale SHA conflict, malformed JSON, root-type mismatch, removed key, changed value type, payload over 450 KB, unauthorized user, GitHub token missing/expired and branch override.
- Confirm the Vercel branch configuration before editing: default is `GITHUB_BRANCH`, then `VERCEL_GIT_COMMIT_REF`, then `main`. A CMS edit may target a deployment branch rather than main.

## 17. Reference data, ephemeris and calculation assets

### Public data inventory

The inspected `public/data/` directory includes at least these named data assets:

- `Planetary Transit correction v4.json` — critical correction reference explicitly checked by the live Playwright regression. The workspace's hybrid longitude calculation depends on it.
- `bav-transit-results.json`, `transit-over-natal-planet-results.json`, `transit-planet-house-results.json`, `moon_nakshatra_transit_matrix.json` — transit interpretation/result datasets.
- `divisional-chart-descriptions.json`, `house-significations.json`, `planet-signification-reference.json`, `planet-significations.json` — chart/planet reference datasets.
- Lal Kitab datasets: `lal-kitab-fundamental-rules.json`, `lal-kitab-planet-in-house-varshphal.json`, `lal-kitab-planetary-significations.json`, `lal-kitab-remedies-planet-in-houses.json`, `lal-kitab-varshphal-house-sign-activation.json`, `lal-kitab-varshphal-planet-in-houses.json`, and `lal-kitab-remedies-planet-in-houses.md`.
- `nakshatra-deity-stories.json` and `panchang-reference.json`.

The CMS catalog is not the full public data inventory. It excludes the transit correction JSON and geographic database by design. Before changing any data file, trace its fetch/import consumers and preserve its key names, record shapes, units, indexing and fallback behaviour.

### Swiss Ephemeris data

`public/ephe/` contains `semo_18.se1`, `sepl_18.se1`, and a minimal README identifying them as Swiss Ephemeris planetary data files. The exact licensing/redistribution terms, provenance, version coverage and runtime consumer were **not established by this source audit**. Do not redistribute, replace, delete or upgrade these binaries until their license, source, version and loading code are verified. Do not assume the presence of these files proves that the application currently loads them.

### Other calculation modules to map before editing

- `public/detailed-dasha-overview.js` and `public/css/detailed-dasha-overview.css`, together with `api/dasha-overview.js`.
- `public/panchang-details.js` and `public/css/panchang-details.css`.
- `public/planetary-reference-transit-adapter.js` and `public/window/transit-timeline.js` / CSS.
- `public/font-scale.js` and `public/quill-fonts.js` (typography/editor support).
- The main workspace and its chart/calculation modules, which consume data and expose globals/events.

This is a verified file inventory, not a completed numerical audit of the astronomy/astrology algorithms. For a calculation change, document the exact formula, time scale, ayanamsa/reference settings, coordinate conventions, units, rounding, data source/version and test vectors. A UI-only regression check does not establish calculation accuracy.

## 18. Live regression and CI

### Existing Playwright check

The repository has `.github/workflows/live-regression.yml` and `tests/live-regression.spec.js`, even though `package.json` has no `test` script.

Observed workflow:

- Triggers manually through `workflow_dispatch`.
- Also triggers on pushes to branch `qa/live-playwright-regression`; this is not a general push-to-main trigger.
- Runs on Ubuntu with Node 22, installs `@playwright/test` and Chromium during the job, and has a 20-minute job timeout.
- Uses `JUPITERASTRO_URL` set to the production static workspace URL at `www.jupiterastrology108.com`.
- Runs `npx playwright test tests/live-regression.spec.js --reporter=list`.
- Uploads browser evidence from `test-results/` even when the test fails.

The test checks the live document returns HTTP 200, title matches the Kundali Research Tool, main form and DOB/TOB/POB controls exist, the planetary transit correction JSON is reachable and parses as an object, and it captures browser page errors and non-analytics failed requests after deferred initialization.

**Coverage limitations:** This is a single live smoke/regression test, not a comprehensive unit or integration suite. It does not currently establish saved-record ownership, login/allowlist behaviour, Dasha numerical correctness, Gemini usage limits, Knowledge Studio writes, Drive folder security, Dropbox OAuth, DOCX conversion, all data files, mobile layouts or all calculation outputs. Do not report those as tested by this workflow.

### Required future test layers

1. Keep the live smoke test as a deployment availability check.
2. Add isolated tests for pure calculation/validation helpers where practical.
3. Add API tests for authentication policy, method handling, input validation, no-store headers, provider errors and response contracts.
4. Add browser tests for critical workspace workflows and feature interactions.
5. Add data integrity checks for JSON shape, expected record counts/keys and correction-data reconstruction if that process is used.
6. Keep test credentials/secrets out of artifacts and logs. Redact tokens, OAuth codes, user data and private file names.
7. Run targeted checks and the live regression after changes to the relevant modules; state explicitly what was and was not tested.

## 19. Environment variables and external services

The following names were observed in source or setup documentation. This is an inventory of names, not confirmation that each variable is configured in every Vercel environment. Never record actual values in this document.

| Variable | Consumer / purpose |
|---|---|
| `GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_DRIVE_SERVICE_ACCOUNT_PRIVATE_KEY` | `api/drive.js` Google Drive read-only service account |
| `DOCX_PDF_CONVERTER_URL`, `DOCX_PDF_CONVERTER_USERNAME`, `DOCX_PDF_CONVERTER_PASSWORD` | `api/drive.js` private Gotenberg endpoint credentials |
| `GOTENBERG_USERNAME`, `GOTENBERG_PASSWORD` | Converter host Basic Auth |
| `GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_REPOSITORY`, `GITHUB_BRANCH` | Knowledge Studio GitHub API integration |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Jupiter AI Gemini proxy |
| `GOOGLE_MAPS_API_KEY` | Geocoding/timezone provider calls; verify exact consumer restrictions before rotating |
| Dropbox OAuth variables (`DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, `DROPBOX_REDIRECT_URI`, `DROPBOX_STATE_SECRET`, `DROPBOX_TOKEN_ENCRYPTION_KEY`) | **Not connected; optional future integration only.** Do not configure or treat as an active deployment dependency unless the user explicitly elects to implement and connect Dropbox. `GOOGLE_CLOUD_PROJECT` is used by the Gemini usage Firestore client as well as being mentioned in the dormant Dropbox setup guide. |

Other active/source-connected external systems observed include Firebase Authentication, Google Apps Script, Google Sheets, Google Drive API, Google Time Zone API, Google Maps/geocoding API, Gemini API, Firestore (Gemini usage counters), GitHub Contents API, Vercel and GitHub Actions, plus the separately hosted Gotenberg/LibreOffice converter. Dropbox is **not connected** and is excluded from active dependencies. OneDrive is absent from the repository inventory and is not an active integration.

**Operational guardrails:**

- Keep secrets only in the relevant server-side environment or provider secret store.
- Check production, preview and development environment scope before relying on a variable.
- Document which external account/project owns each resource and who can rotate it, without recording secret values.
- Before rotating credentials, plan overlap/rollout and verify the integration after redeploy.
- Provider quotas, OAuth app mode/approval, Firebase rules, Apps Script deployment version, GitHub token scope and Drive folder sharing are operational dependencies, not source-code-only concerns.
- A successful local build does not verify any of these remote dependencies.

## 20. Documentation status and maintenance register

Use these status labels in future updates:

- **Verified in source:** directly confirmed in the named repository file/tree.
- **Verified by test:** directly exercised by a named test and result.
- **Needs runtime verification:** source/setup exists but live deployment, credentials, provider configuration or end-to-end behaviour was not checked.
- **Discrepancy:** source files contradict each other or a referenced route/resource is absent.
- **Proposed / not implemented:** design intent only; never present it as current behaviour.

### Current audit status — 26 Dec 2026

| Area | Status |
|---|---|
| Main static workspace and saved-record/auth baseline | Source inspected; live behaviour reported stable by owner, not freshly runtime-tested in this audit |
| Dasha Overview API | Source inspected; numerical correctness and browser/API end-to-end behaviour need tests |
| Gemini API | Source inspected; provider configuration, quota/rate controls and end-to-end behaviour need runtime verification |
| Timezone API | Source inspected; public exposure/quota policy and provider configuration need verification |
| Google Drive Library | Main API and browser modules inspected; production service-account access and representative file tests need runtime verification |
| Dropbox Library | **Not connected; optional dormant frontend/setup material only.** No `/api/dropbox` handler exists in the reviewed `main` tree. Excluded from active dependency, deployment and release gates by owner clarification. |
| Preview engine | Source responsibilities inventoried; format-by-format rendering regression not run |
| DOCX converter | Docker/config/setup inspected; actual host deployment, credentials and output fidelity not verified |
| Knowledge Studio | API, shared library, UI and setup inspected; production GitHub token/branch and save/restore flows not exercised |
| Public reference data | File inventory inspected; not every consumer/schema/data record audited |
| Swiss Ephemeris files | Presence verified; licensing, provenance, runtime loading and version not verified |
| Playwright CI | Workflow/spec source inspected; workflow not executed as part of this documentation update |
| Next.js App Router routes | Explicitly out of scope for this version of the stability inventory |

### Maintenance rule

At every material documentation update, record:

1. Audit date and exact `main` commit SHA.
2. Documentation branch and resulting documentation commit SHA.
3. Files/modules newly inspected and files not inspected.
4. New or resolved discrepancies.
5. Test commands/workflows actually run and their results.
6. Runtime checks still outstanding.
7. Whether the change is source-verified, test-verified, needs runtime verification, or remains proposed.

Do not call this document an exhaustive audit unless every repository subsystem and its runtime dependencies have actually been traced. Update this file when architecture, routes, auth policies, storage, provider configuration, data formats, tests or deployment procedures change.

---

## 21. Expanded audit change record

- **26 Dec 2026:** Expanded the original stability framework with API route contracts, auth-policy distinctions, Library/Drive/Dropbox/preview architecture, DOCX converter operations, Knowledge Studio, reference data/ephemeris, Playwright CI, environment-variable inventory, audit statuses and maintenance rules. Next.js App Router routes intentionally excluded. Documentation-only change; no application source or production service changed.


## 22. Final source-level repository audit — 26 Dec 2026

### Audit identity and limits

- Repository: `ankit108kumar/jupiter-astro`.
- Audited source baseline: `main` at commit `196ae4855ca567f6c6856ea1459340c96b47ac6a`.
- Documentation destination: existing branch `docs/stability-framework-readme-20261226`; this audit update does not merge into `main`.
- Repository tree inventory: 171 paths in the inspected recursive tree.
- Scope: root configuration and operational documentation; root-level `api/` and `lib/`; the public static workspace entry document and its script graph; public browser modules, Library modules, Knowledge Studio, reference-data loaders, CI workflows and data/ephemeris inventory.
- Explicit exclusion: `app/` Next.js App Router routes/pages and route-specific behaviour. They are not audited or certified by this document.
- Method: source/tree inspection only. No deployment, live endpoint, browser session, production account, secret store, Firestore database, Google Drive, GitHub write, or converter host was exercised. No application code was changed.

### Main application entry and script dependency graph

The inspected static workspace entry is:

- `public/8a9K79m85R0t2B7x6C7p48n8V16d0J85.html` — approximately 426 KB at the audited revision.
- It loads the planetary longitude reconstruction engine, the primary bundled workspace script, Dasha overview, Firebase/account/email verification modules, Library window/preview/Drive modules, Transit Timeline, Birth Chart Analysis, Degree Return engine/UI, Astrologer Notes, Lagna Analysis, Saved Records panel, Lal Kitab analysis/reverse-search and supporting styles.
- It references same-origin `/api/geocode?q=` from the workspace.
- It exposes and consumes shared browser globals, including `JAPlanetaryLongitude`, `JAPlanetaryReconciliation`, `JAPlanetaryReference`, `DetailedDashaOverview`, `JupiterTransitTimeline`, `JupiterTransitTimelineCharts`, `JASavedRecordsPanel` and the Firebase auth state globals.
- Script order and global contracts are important integration boundaries. A script can load successfully yet still fail if it executes before the global it consumes is ready. Any change to these modules must verify script ordering, initialization timing, event contracts and duplicate-load behaviour.

The repository also contains `public/window/library-app.html` and a service worker. The Library app shell lists Drive and Dropbox browser scripts in its assets. The Dropbox script is not evidence of a connected provider; see section 25.

### Browser modules audited

The following non-App-Router modules were inspected at source level and added to the subsystem map:

| Module | Source responsibilities and interfaces |
|---|---|
| `public/detailed-dasha-overview.js` | Builds MD/AD/PD timeline rows, placement/lordship details, date labels, selection/scroll virtualization, running-sequence lookup, caching and invalidation; exports `window.DetailedDashaOverview`. Numerical correctness still requires independent test vectors. |
| `public/panchang-details.js` | Loads `panchang-reference.json`; computes and renders Panchang intervals, tithi/nakshatra/yoga/karana, sunrise/sunset-based day periods, transit/house and lagna panels; supports table copy/CSV/TSV/PDF export, fullscreen/minimize/close and theme persistence. |
| `public/planetary-longitude-reconstruction.js` | Validates reference database, parses explicit time offsets, builds event anchors and PCHIP residual interpolation, derives direction and longitude, exposes diagnostics and calculate/calculateAll/reference-event interfaces. |
| `public/planetary-reference-reconciliation.js` | Parses reference event timestamps/timezone offsets, builds interval indexes, reports coverage states, caches database in IndexedDB, revalidates stale data, verifies calculated labels and derives hybrid Navamsa intervals when configured. |
| `public/planetary-reference-transit-adapter.js` | Bridges ephemeris longitude callbacks, transit positions, labels, reference reconciliation and interval retrieval for the timeline. |
| `public/nakshatra-pada-navamsa.js` | Resolves Nakshatra Pada/Navamsa intervals at a timestamp. |
| `public/window/transit-timeline.js` | Main transit interface and calculations including Moon transit matrix, Latta, Janma Rashi, Vedha/reverse Vedha, natal matches, BAV, house/planet significations, duration tooltips and table exports. Loads multiple public JSON datasets lazily. |
| `public/window/birth-chart-analysis.js` | Reads the active Transit Timeline chart registry/context, selects chart/varga and renders chart analysis. Depends on shared chart globals. |
| `public/window/degree-return-engine.js` | Pure calculation engine for planetary degree-return/orb intervals, sample limits and multi-planet interval intersection. |
| `public/window/degree-return.js` | Auth-aware Degree Return UI, chart configuration, selected-chart snapshots, search/results, controls and window lifecycle; depends on the engine and active chart context. |
| `public/window/astrologer-notes.js` | Auth-gated local notes UI with independent/chart-linked notes, localStorage persistence, filtering and editing. Source shows local browser storage, not server synchronization. |
| `public/window/lagna-analysis.js` | Builds a 21-parameter analysis outline from active chart data, D1/D9/D10, Dasha and transit context; copy and window lifecycle. |
| `public/window/lal-kitab-analysis.js` | Loads four Lal Kitab reference datasets and renders natal/Varshphal/remedy analysis. |
| `public/window/lal-kitab-reverse-search.js` | Parses filters, searches/caches year-based chart placements, batches background scans and persists recent searches/cache in localStorage. |
| `public/window/saved-records-panel.js` | Auth-aware Saved Records panel, tags/search, API load, recent-opened chart history and sidebar preferences. Recent history and sidebar state are browser-local. |
| `public/font-scale.js`, `public/quill-fonts.js` | Font scaling and on-demand Quill font loading. |
| `public/knowledge-entry.js`, `public/knowledge-studio.js` | Knowledge Studio entry/auth synchronization and JSON/Markdown editor, dataset loading, validation, save, history and restore UI. |
| `public/window/library-window.js`, `library-drive.js`, `library-preview.js` | Library shell/provider selection, Google Drive browsing, IndexedDB caching, filtering/sorting/pagination, preview/render/search/export and format-specific viewers. |
| `public/window/library-dropbox.js` | Dropbox browser-side connector shell, which expects a backend API. It is not connected and is excluded from active dependencies. |

The source-level inventory does not imply every UI state or calculation path has been exercised. The large transit and preview modules need targeted browser regression coverage after changes.

### API and server-library audit findings

| Endpoint/module | Source-confirmed behaviour | Outstanding verification / risk boundary |
|---|---|---|
| `api/saved-records.js` | GET only; calls `verifyFirebaseUser`; fetches Google Apps Script response; normalizes rows; 4 MB response cap; no-store/private headers. | Still a read-through integration. No POST/write/ownership implementation is present in this handler. Verify Apps Script deployment, sheet permissions, response contract and record identity. |
| `api/dasha-overview.js` | POST only; calls `verifyFirebaseSession`; validates MD list, year length and D1/D9 detail maps; generates AD/PD rows; private no-store response. | Session verification is not allowlist verification. Numerical date/period calculations and maximum generated-row load need test vectors. |
| `api/gemini.js` | POST only; Firebase session required; astrology relevance keyword gate; message/context size limits; Gemini provider call; per-client-address usage document updated transactionally in Firestore. | Source increments request count but does not show a hard request-rate ceiling or maximum request-count rejection. Unknown-question threshold is not equivalent to general request throttling. Confirm timezone/day-boundary policy, Firestore availability and Gemini quota/cost controls. |
| `api/drive.js` | GET actions list/status/download/convert-docx; Firebase session required; service-account Drive read-only scope; folder ancestry check bounded to 30 levels; shortcut target checked; native Workspace export; streamed file/PDF responses. | Verify service-account sharing and real Shared Drive/shortcut cases. DOCX conversion buffers the source into memory (50 MB cap) before forwarding; test function memory/time budget and converter timeout. |
| `api/knowledge.js` + `lib/knowledge-cms.js` | No-store API; catalog/read/history GET and save/restore POST; Firebase ID token verification; CMS-specific admin allowlist; GitHub Contents API; 450 KB body limit; SHA conflict check; JSON root/schema preservation. | Verify token scopes, configured branch, GitHub API failures, concurrent save/restore and production admin access. |
| `api/geocode.js` | GET only; validates query length 3–200; calls Google Geocoding and returns up to five normalized candidates. | No Firebase authentication or application-level rate limit is visible in this handler. Confirm Google key API/referrer restrictions, quota alerts and abuse controls. |
| `api/timezone.js` | GET only; validates latitude/longitude/timestamp ranges; calls Google Time Zone API. | No Firebase authentication or application-level rate limit is visible in this handler. Confirm key restrictions, quota alerts and abuse controls. |
| `lib/server-auth.js` | Separates `verifyFirebaseSession` from `verifyFirebaseUser`. The latter verifies token, email verification and (by default) Google Apps Script email allowlist; allowlist cached in memory for 60 seconds. | Do not treat the two helpers as equivalent. Confirm Apps Script availability, revocation/allowlist propagation expectations and auth failure behaviour. |
| `lib/gemini-usage.js` | Service-account OAuth for Firestore; hashes client address before storing usage; transactional daily counters in `geminiUsage`. | Firestore transaction contention, retention/cleanup, day-boundary and outage policy need operational tests. |
| `lib/knowledge-cms.js` | Defines CMS admin addresses and dataset allowlist; GitHub repository/branch/token configuration; server-side GitHub operations. | Verify every UI-exposed dataset matches the intended allowlist and token is never exposed to client code/logs. |

**Authentication policy distinction:** `verifyFirebaseSession` validates a Firebase ID token and user identity but deliberately does not invoke the email allowlist or require verified email. `verifyFirebaseUser` requires a verified email and, by default, the Apps Script allowlist. Knowledge Studio disables the helper's general allowlist option and applies its own CMS administrator policy. Endpoint access decisions must be reviewed against the intended audience for that feature.

### Security and operational observations from source

1. The Geocoding and Time Zone endpoints are public GET handlers in the inspected source; no per-IP rate limiter or Firebase gate is visible. This is a source observation, not proof that provider-level restrictions or platform-level controls are absent.
2. Gemini usage accounting limits repeated unknown-topic requests, but the inspected code does not implement a general requests-per-minute ceiling or a hard maximum for the stored request counter.
3. The Drive API enforces a configured root-folder ancestry check for list/download/conversion and checks shortcut targets. This boundary must remain intact in any future file action.
4. The converter route checks HTTPS and Basic Auth configuration and caps source DOCX size at 50 MB; source bytes are buffered in the Vercel handler before conversion.
5. Browser modules rely on shared globals and some localStorage/IndexedDB caches. User-specific data must not be moved into shared caches without identity scoping and explicit migration tests.
6. Static source review cannot confirm production environment variables, provider-side key restrictions, Google IAM roles, Firebase rules, Vercel function limits or actual OAuth configuration.

### CI, build and repository configuration observations

- `package.json` defines `dev`, `build`, `start` and `lint`; it has no `test` script and does not declare Playwright as a project dependency.
- `.github/workflows/live-regression.yml` installs Playwright dynamically during the workflow and runs a single live smoke test against the static workspace URL. It is not a comprehensive test of the Next.js application.
- `.github/workflows/jekyll-docker.yml` runs on pushes and pull requests to `main` and invokes `jekyll/builder:latest`. The inspected repository tree does not contain a root `_config.yml` or conventional Jekyll site source. This workflow/repository mismatch should be checked by the repository owner; it was not changed during this audit.
- `next.config.ts` contains both an exported empty `NextConfig` object and a separate CommonJS `module.exports` assignment for `allowedDevOrigins`. This configuration should be validated with the actual deployed Next.js version before any edit; no runtime conclusion is drawn here.
- No build, lint, workflow or Playwright test was executed as part of this read-only audit. Do not interpret source inspection as a passing build or passing regression run.

### Active integration classification

| Integration | Classification |
|---|---|
| Firebase Authentication | Active source dependency for browser login and protected APIs; production configuration still needs runtime verification. |
| Google Apps Script / Sheets | Active source dependency for email allowlist/auth event logging and Saved Records read-through. |
| Google Drive | Active Library provider and server API dependency. |
| Google Maps Geocoding / Time Zone | Active API provider dependencies. |
| Gemini API + Firestore | Active Jupiter AI provider and usage-accounting dependencies. |
| GitHub Contents API | Active Knowledge Studio persistence/history dependency. |
| Gotenberg / LibreOffice | Optional DOCX-to-PDF capability; requires separately deployed private converter and Vercel credentials. |
| Dropbox | **Not connected.** Optional future integration only. Exclude from active dependencies, required environment variables, release gates and stability acceptance criteria. Browser shell/setup notes may remain as dormant reference material. |
| OneDrive | Not present in the audited repository inventory; not connected and not an active integration. Do not add it to active dependency documentation. |

### Data and asset audit boundary

The tree contains the public reference datasets listed in section 17, the large planetary transit correction JSON, a geographic database JSON, the ephemeris files under `public/ephe/`, and a DE440 Moon audit sample under `research/de440-moon-audit/data/`. Browser consumers for key transit/Panchang/Lal Kitab data were traced at source level. This audit did not validate every JSON row, recompute astronomical events, independently verify the ephemeris provenance/licence, or prove the accuracy of derived calculations.

### Final audit disposition

- **Source inventory:** completed for the scoped non-App-Router application and operational files listed above.
- **Architecture/dependency mapping:** substantially completed at source level; shared-global contracts and external provider boundaries documented.
- **Dropbox/OneDrive classification:** corrected; neither is an active dependency.
- **App Router:** explicitly excluded, not audited.
- **Runtime and numerical verification:** not completed; requires controlled deployment tests, API integration tests, browser regression and astronomy test vectors.
- **Application changes:** none.
- **Production changes:** none.
- **Main branch:** unchanged by this audit.
- **Documentation status:** final source-level audit update; not a claim of runtime certification or numerical correctness.

## 23. Final audit change record

- **26 Dec 2026:** Completed the scoped read-only source audit of the repository tree, static workspace entry/script graph, browser modules, server APIs, auth helpers, Library/preview, Knowledge Studio, data consumers, CI and operational configuration. Added module-level inventory, API/auth distinctions, security observations, CI/config discrepancies and explicit verification limits. Corrected Dropbox to not connected/optional/dormant and OneDrive to absent/not active. Next.js App Router remains excluded. Documentation-only update; no application source, production configuration or `main` branch change.
