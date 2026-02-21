# CardPilot Comprehensive Testing Plan

## 1. Purpose
Define a complete, repeatable testing strategy for CardPilot (web app + Chrome extension + shared engine + Supabase backend) to ensure:
- Recommendation correctness
- Auth/session reliability
- Sync consistency between web and extension
- Logging robustness
- Demo and release readiness

## 2. Test Objectives
1. Verify recommendation outputs are correct and deterministic for the 10 target merchants.
2. Prevent regressions in scoring logic, category resolution, and confidence handling.
3. Validate extension behavior under real checkout DOM variability.
4. Ensure auth/session flows are resilient to expiration and refresh failures.
5. Confirm event logging is reliable (retry, dedupe, failure isolation).
6. Validate security/privacy constraints (no PAN/CVV/expiry storage, authorized API access).

## 3. Scope
In scope:
- `packages/shared` scoring, catalog, heuristics, explanation input/output contracts.
- `apps/web` login/dashboard flows and `/api/category-resolve`.
- `apps/extension` popup auth/sync, content widget, background alarms/logging queue.
- `supabase` schema, RLS, seed behavior, override map, profile version handling.

Out of scope (MVP):
- Payment execution/autofill.
- Apple Pay/Google Pay/PayPal/Shop Pay flows.
- Advanced rewards constraints (caps, rotating categories, offers).

## 4. Test Environments
### Local Dev
- Node runtime used by developers.
- Local web app (`npm run dev:web`) + built extension (`npm run build -w @cardpilot/extension`).
- Supabase project (dev) with seeded data.

### Staging-like Demo Environment
- Stable Supabase instance with production-like RLS and OAuth config.
- Known-good extension build loaded in Chrome profile dedicated to testing.

### Browser Matrix
- Required: latest stable Chrome on macOS.
- Recommended: latest stable Chrome on Windows for popup/layout parity.

## 5. Test Data and Fixtures
Required baseline data:
- Top 20 card catalog seeded.
- Merchant overrides seeded for 10 validation domains.
- At least 3 standard user profiles:
  - `test-basic` (3 cards)
  - `test-power` (10+ cards)
  - `test-empty` (0 cards)

Synthetic checkout fixture pages (recommended):
- Static HTML fixtures for low-confidence and high-confidence category text samples.
- Include forms with/without card fields to test widget detection boundaries.

## 6. Test Strategy by Layer
## 6.1 Unit Tests
Target: pure logic and deterministic behavior.

Priority modules:
- `packages/shared/src/recommend.ts`
- `packages/shared/src/merchant.ts`
- `packages/shared/src/ai.ts` (stub behavior)

Core assertions:
- Ranking by estimated cash value first, points second.
- Alternative threshold (`>= 90%`) and max 3 alternatives.
- Fallback multiplier behavior (`other` / default `1x`).
- Domain heuristic normalization (`www.` handling, suffix matching).
- Confidence threshold behavior (`lowConfidence`).

Minimum coverage target:
- 90%+ statements on `packages/shared`.

## 6.2 API Integration Tests
Target endpoint:
- `POST /api/category-resolve`

Test cases:
- Invalid body -> `400`.
- Missing domain -> `400`.
- Auth required enabled + no auth -> `401`.
- Rate limit exceeded -> `429` with `Retry-After`.
- Override hit returns `source=override`.
- AI result normalized to valid schema.
- Low-confidence path triggers MCC fallback with timeout handling.
- MCC failure still returns valid fallback response.
- High-confidence writeback creates/updates `merchant_category_map` cache row.

Assertions:
- Response always includes valid `{ category, confidence, source }`.
- `confidence` is clamped to `[0,1]`.

## 6.3 Web App Integration Tests
Targets:
- `/login`
- `/dashboard`

Cases:
- Unauthenticated users are redirected from dashboard.
- Card selection save updates `user_cards` correctly.
- Save updates `profiles.profile_version`.
- Dashboard status messaging is user-actionable when sync is needed.

## 6.4 Extension Integration Tests (Manual + Automated where feasible)
### Popup
- Email/password sign-in success/failure.
- Google sign-in success/cancel/error path.
- Manual sync reflects card counts and sync state.
- Stale profile detection prompts sync when `profile_version` increases.

### Background
- Sync runs on install/startup and 6-hour interval.
- Expired refresh token clears session cleanly.
- Queue-based event logging retries and drops after max attempts.
- Dedupe suppresses repeated events in short window.

### Content Script Widget
- Appears only when checkout card fields are detected.
- Displays recommendation, explanation, alternatives.
- Low-confidence inline category chips replace browser prompt.
- Category confirmation triggers immediate recompute.
- Resolver auth header behavior with/without stored session.

## 6.5 End-to-End (E2E) Flows
Critical journeys:
1. New user login -> dashboard card selection -> extension sync -> checkout recommendation.
2. Existing user updates cards on dashboard -> extension stale warning -> sync -> updated recommendation.
3. Session expires -> background refresh fails -> signed-out behavior without crashes.
4. Low-confidence checkout -> inline confirmation -> recomputed recommendation.
5. Logging endpoint unavailable -> recommendation still renders; retries scheduled.

Success criteria:
- All critical journeys pass with no blocker defects.

## 6.6 Data, Security, and Privacy Tests
- Verify no PAN/CVV/expiry written to extension storage or Supabase tables.
- Validate RLS policies:
  - users can only read/write own `profiles` and `user_cards`.
  - users cannot insert events for other users.
- Verify resolver auth modes:
  - bearer validation path
  - API key path
  - deny path when auth required
- Verify extension storage contains only expected keys (`authConfig`, session tokens, sync status, cache markers, userCards).

## 6.7 Performance and Reliability Tests
- Measure resolver latency (p50/p95) with and without MCC fallback.
- Confirm timeout boundary for MCC fallback (~1.8s) prevents request hangs.
- Stress test logging queue with burst events to validate bounded retries and no UI impact.
- Verify extension widget render remains responsive on large DOM pages.

## 7. Regression Suite Definition
Run on every merge:
1. Typecheck (`npm run typecheck`)
2. Shared unit tests
3. API integration tests for `/api/category-resolve`
4. Smoke E2E flow (login -> save cards -> checkout recommendation)

Run before demo/release candidate:
1. Full 10-merchant validation matrix (`docs/VALIDATION_MATRIX.md`)
2. Full critical-journey E2E suite
3. Manual extension popup/background checklist
4. Security/privacy checklist

## 8. Defect Severity and Exit Criteria
Severity levels:
- P0: Data leak/security/privacy violation, crash, broken auth, wrong top recommendation for seeded demo merchants.
- P1: Incorrect low-confidence behavior, sync inconsistency, logging pipeline non-functional.
- P2: UI defects, non-blocking copy/layout issues.

Release/demo exit criteria:
- 0 open P0 defects.
- 0 open P1 defects on critical journeys.
- 10/10 pass in validation matrix.
- Resolver contract tests all green.
- Sync/session reliability checks pass on install/startup/manual sync.

## 9. Ownership and Cadence
Per-change (developer):
- Run typecheck and targeted tests for changed areas.

Daily (during active build):
- Smoke E2E for auth, sync, recommendation.

Before demo:
- Execute full matrix + demo runbook rehearsal (`docs/DEMO_RUNBOOK.md`).

Ownership:
- Shared engine tests: core logic owner.
- API tests: web/backend owner.
- Extension tests: extension owner.
- Final sign-off: demo operator + tech owner.

## 10. Tooling Recommendations
Suggested additions (if not already present):
- Unit/integration: Vitest.
- Web E2E: Playwright.
- API contract checks: Supertest (or Playwright API testing).
- Coverage reporting for shared package and API route modules.

## 11. Traceability Matrix
Map PRD requirements to verification artifacts:
- Best card recommendation correctness -> unit tests + validation matrix.
- Transparent explanation -> widget integration checks.
- Low-confidence handling -> content script tests + E2E flow.
- Auth + cloud sync -> popup/background/web integration tests.
- Logging for quality analysis -> background queue/retry tests + DB verification.

## 12. Immediate Next Actions
1. Stand up automated unit tests for `packages/shared` first.
2. Add API integration tests for `/api/category-resolve` covering auth/rate-limit/override/fallback.
3. Add one automated smoke E2E for web+extension sync loop.
4. Keep `docs/VALIDATION_MATRIX.md` as the manual deterministic gate before each demo.
