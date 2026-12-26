# Saved Records anonymous-write abuse protection — separate design

## Status

Proposed design only. Not implemented or enabled by PR #63. This change is intentionally separate from Saved Records ownership and authentication rules.

## Risk

The public `POST /api/saved-records` endpoint permits anonymous saves, which are intentionally assigned shared ownership (`ALL`). An attacker can repeatedly call the Vercel endpoint and cause the server to generate valid HMAC-signed requests to Apps Script. HMAC prevents direct unsigned calls to Apps Script; it does not prevent abuse through the public bridge.

## Scope

- Initially limit anonymous `save` operations only.
- Do not rate-limit or alter authenticated listing, authenticated saves, owner-only updates, administrator access, record visibility, or the ownership assignment matrix.
- Keep all ownership decisions independent of the rate-limit decision.

## Proposed enforcement

1. Enforce the limit at the Vercel API boundary before calling Apps Script.
2. Use a shared, durable counter store. Do not use process-local memory because serverless instances do not share counters reliably.
3. Derive the client key only from Vercel's trusted `x-real-ip` header. Never use browser-supplied `x-forwarded-for`.
4. Apply a configurable per-IP window and burst limit. Thresholds must be selected and approved separately; this document does not invent them.
5. Return HTTP 429 and a `Retry-After` header when the limit is exceeded.
6. Bound and validate request size before consuming rate-limit capacity.
7. Use short retention for rate-limit keys and avoid retaining raw IP addresses longer than operationally necessary; prefer a keyed hash as the stored identifier.
8. Define explicit store-outage behaviour. The initial safe default should reject anonymous writes with HTTP 503 if the shared limiter is unavailable, while leaving authenticated requests and reads unaffected.

## Required tests

- Anonymous saves below and above the configured threshold.
- Window reset and `Retry-After` accuracy.
- Multiple concurrent requests across separate serverless instances.
- Missing or malformed trusted IP metadata.
- Spoofed `x-forwarded-for` does not alter the rate-limit key.
- Limiter-store outage fails safely for anonymous writes.
- Authenticated saves, reads, updates and administrator access remain unchanged.
- No change to Column A, Column K, Column L, permanent IDs or owner assignment.

## Dependencies and rollout

Select and provision the shared durable store before implementation. Do not introduce a package or environment variable until the provider and operational limits are approved. Deploy to Preview first, inspect 429 behaviour and verify that legitimate anonymous use remains practical. Production enablement is a separate approval.

## Explicit non-goals

No ownership-policy change, no login-eligibility change, no blanket IP block, no Apps Script replacement, no in-memory limiter, and no production activation in this change.
