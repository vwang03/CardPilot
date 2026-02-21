# CardPilot Implementation Plan (Agent Handoff)

## 1. Objective
Take current MVP scaffold to demo-ready product with reliable auth sync, category accuracy, and 10/10 validation recommendation performance.

## 2. Guiding Constraints
- 2-day hackathon delivery pace.
- Prefer reliability and deterministic behavior over broad feature scope.
- Keep PCI exposure minimal (no card credential storage).

## 3. Current Baseline (Done)
- Core scoring engine and card catalog completed.
- Web onboarding skeleton with Supabase hooks completed.
- Extension checkout widget and recommendation display completed.
- Extension popup auth (email/password + Google OAuth) completed.
- Manual sync from Supabase to extension storage completed.
- Event logging pipeline started.
- Category resolver API route created.

## 4. Immediate Next Steps (P0)

### P0.1 Automatic card sync and session refresh in extension (Completed on Feb 21, 2026)
Why:
- Current sync requires manual popup interaction.

Tasks:
- Add background job to refresh session and cards on:
  - extension install/startup
  - periodic interval (e.g., every 6h)
  - popup sign-in success
- Persist sync timestamp and last sync status.
- If refresh token expires, set signed-out state cleanly.

Acceptance criteria:
- Signed-in user gets latest cards without opening popup.
- Expired sessions are handled without crashing content script.

Implemented:
- Added background sync on install/startup plus repeating 6-hour alarm.
- Added session refresh before sync/API work; expired/invalid refresh clears extension session safely.
- Added sync status persistence (`cardSyncState`) and popup surfacing of last sync.
- Added popup -> background sync message (`sync_cards`) for immediate refresh.

### P0.2 Replace low-confidence prompt placeholder UX (Completed on Feb 21, 2026)
Why:
- `prompt(...)` is not polished and brittle.

Tasks:
- Implement inline category confirmation UI in widget.
- Provide quick-select categories (travel, dining, grocery, gas, online retail, other).
- Recompute recommendation immediately after confirmation.
- Optionally log confirmed category for future heuristic tuning.

Acceptance criteria:
- No browser prompt dialogs in recommendation flow.
- Low-confidence interactions stay inside widget.

Implemented:
- Replaced `prompt(...)` with inline category chips in the floating widget.
- Added quick-select options: travel, dining, grocery, gas, online retail, other.
- Confirmation immediately recomputes recommendation and explanation in-widget.

### P0.3 Close web-dashboard to extension sync loop (Mostly completed on Feb 21, 2026)
Why:
- Dashboard saves to Supabase, but extension should react to changes quickly.

Tasks:
- After dashboard save, optionally trigger extension sync hint (documentation/UI instruction for now).
- Add endpoint or storage-based version marker (`profile_version`) to detect stale extension card cache.

Acceptance criteria:
- User updating cards on web can get refreshed extension recommendations without confusion.

Implemented:
- Added `profiles.profile_version` schema field for stale-cache detection.
- Dashboard now updates `profile_version` on card save and tells user how to trigger immediate extension refresh.
- Extension popup checks remote `profile_version` vs cached local version and prompts user to sync when stale.

Remaining:
- Optional: background-triggered proactive stale check outside popup lifecycle.

### P0.4 Harden recommendation event logging (Completed on Feb 21, 2026)
Why:
- Logging should be resilient and measurable.

Tasks:
- Handle network failures and non-2xx responses.
- Add retry with bounded backoff in background worker.
- Add dedupe guard (same domain/category/card within short window).

Acceptance criteria:
- Failed log attempts do not break recommendation rendering.
- Event table gets stable data with lower duplication.

Implemented:
- Added background queue for recommendation events with persisted storage.
- Added bounded retry/backoff via alarm-driven flush.
- Added dedupe guard for repeated domain/category/recommended-card events in a short window.
- Logging failures are isolated from content rendering path.

## 5. Category Accuracy Track (P1)

### P1.1 Productionize `/api/category-resolve` (Completed on Feb 21, 2026)
Tasks:
- Add auth/rate limiting strategy as needed.
- Add deterministic response schema validation.
- Add merchant map cache writeback (`merchant_category_map`) when confidence >= threshold.
- Integrate MCC fallback contract with timeout and failure handling.

Acceptance criteria:
- Response consistently contains `{ category, confidence, source }`.
- Category resolver is robust under fallback failures.

Implemented:
- Added request auth strategy:
  - bearer token auth via Supabase user verification
  - optional API key auth via `x-cardpilot-api-key` + `CATEGORY_RESOLVE_API_KEY`
  - optional strict auth gate via `CATEGORY_RESOLVE_REQUIRE_AUTH=true`
- Added in-memory per-identity rate limiting with `429` + `Retry-After`.
- Added deterministic payload/prediction normalization and category/confidence validation.
- Added MCC fallback timeout handling (abort around 1.8s) and safe failure fallback.
- Added merchant map cache writeback for high-confidence results.

### P1.2 Merchant heuristic override table (Completed on Feb 21, 2026)
Tasks:
- Build seed/management flow for domain->category overrides.
- Prefer override when available, then AI, then fallback.

Acceptance criteria:
- Demo merchants can be pinned for deterministic 10/10 behavior.

Implemented:
- Added unique index on `merchant_category_map.merchant_domain` for stable upsert behavior.
- Seeded override rows for all 10 validation merchants in `supabase/seed.sql`.
- Resolver now reads override rows first and returns deterministic category before model fallback.
- Added management runbook at `docs/MERCHANT_OVERRIDES.md`.

## 6. Demo Readiness Track (P1)

### P1.3 QA harness for fixed 10 merchants (Completed on Feb 21, 2026)
Tasks:
- Create validation checklist doc and expected outcomes.
- Add script or manual test matrix with:
  - detected category
  - confidence
  - recommended card
  - alternatives
- Capture pass/fail results and remediation notes.

Acceptance criteria:
- 10/10 expected top recommendation in validation matrix.

Implemented:
- Added validation checklist/matrix doc with expected category and top-card outcomes at `docs/VALIDATION_MATRIX.md`.
- Included pass/fail summary and remediation notes for drift debugging.

### P1.4 Demo script assets (Completed on Feb 21, 2026)
Tasks:
- Script user journey: sign-in -> select cards -> checkout recommendations -> low-confidence flow.
- Prepare fallback recording in case live merchant DOM changes.

Acceptance criteria:
- 3-minute demo runs cleanly end-to-end.

Implemented:
- Added demo operator runbook at `docs/DEMO_RUNBOOK.md`.
- Included backup recording plan and contingency switches.

## 7. Technical Debt and Risks
- Next build emits workspace lockfile patch warnings (`ENOWORKSPACES`) in this environment.
  - Mitigation: accept for hackathon or move to pnpm/turborepo later.
- Node version warnings from Supabase SDK on Node 18.
  - Mitigation: upgrade to Node 20+ when environment allows.
- Google OAuth redirect behavior depends on Chrome extension configuration.
  - Mitigation: verify OAuth redirect URL in Supabase provider settings.

## 8. Recommended Execution Order
1. Completed: P0.1 automatic sync/session refresh
2. Completed: P0.2 inline low-confidence UI
3. Completed: P0.3 web-dashboard to extension sync loop closure
4. Completed: P0.4 logging hardening
5. Completed: P1.1 resolver productionization
6. Completed: P1.2 merchant overrides for demo determinism
7. Completed: P1.3 10-merchant QA harness/matrix
8. Completed: P1.4 demo runbook/polish

## 9. Suggested Branching and Commits
- Branch naming: `codex/<short-topic>`
- Suggested commit sequence:
  - `feat(extension): add background auto-sync and session refresh`
  - `feat(extension): replace low-confidence prompt with inline confirmation`
  - `feat(logging): add retry and dedupe for recommendation events`
  - `feat(api): harden category-resolve with cache and fallback timeouts`
  - `test(validation): add 10-merchant recommendation matrix`

## 10. Quick Start Commands for Next Agent
- Install: `npm install`
- Typecheck: `npm run typecheck`
- Web dev: `npm run dev:web`
- Extension build: `npm run build -w @cardpilot/extension`
- Load extension from: `apps/extension/dist`

## 11. Definition of Done for Handoff Completion
- Completed: Extension auth/sync is automatic and resilient.
- Completed: Low-confidence flow is polished inline.
- Completed: Resolver and event logging are stable.
- Completed: Validation matrix shows 10/10 on fixed merchants.
- Completed: Demo can be run by a new operator with minimal setup friction.
