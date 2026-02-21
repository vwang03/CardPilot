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

### P0.1 Automatic card sync and session refresh in extension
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

### P0.2 Replace low-confidence prompt placeholder UX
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

### P0.3 Close web-dashboard to extension sync loop
Why:
- Dashboard saves to Supabase, but extension should react to changes quickly.

Tasks:
- After dashboard save, optionally trigger extension sync hint (documentation/UI instruction for now).
- Add endpoint or storage-based version marker (`profile_version`) to detect stale extension card cache.

Acceptance criteria:
- User updating cards on web can get refreshed extension recommendations without confusion.

### P0.4 Harden recommendation event logging
Why:
- Logging should be resilient and measurable.

Tasks:
- Handle network failures and non-2xx responses.
- Add retry with bounded backoff in background worker.
- Add dedupe guard (same domain/category/card within short window).

Acceptance criteria:
- Failed log attempts do not break recommendation rendering.
- Event table gets stable data with lower duplication.

## 5. Category Accuracy Track (P1)

### P1.1 Productionize `/api/category-resolve`
Tasks:
- Add auth/rate limiting strategy as needed.
- Add deterministic response schema validation.
- Add merchant map cache writeback (`merchant_category_map`) when confidence >= threshold.
- Integrate MCC fallback contract with timeout and failure handling.

Acceptance criteria:
- Response consistently contains `{ category, confidence, source }`.
- Category resolver is robust under fallback failures.

### P1.2 Merchant heuristic override table
Tasks:
- Build seed/management flow for domain->category overrides.
- Prefer override when available, then AI, then fallback.

Acceptance criteria:
- Demo merchants can be pinned for deterministic 10/10 behavior.

## 6. Demo Readiness Track (P1)

### P1.3 QA harness for fixed 10 merchants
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

### P1.4 Demo script assets
Tasks:
- Script user journey: sign-in -> select cards -> checkout recommendations -> low-confidence flow.
- Prepare fallback recording in case live merchant DOM changes.

Acceptance criteria:
- 3-minute demo runs cleanly end-to-end.

## 7. Technical Debt and Risks
- Next build emits workspace lockfile patch warnings (`ENOWORKSPACES`) in this environment.
  - Mitigation: accept for hackathon or move to pnpm/turborepo later.
- Node version warnings from Supabase SDK on Node 18.
  - Mitigation: upgrade to Node 20+ when environment allows.
- Google OAuth redirect behavior depends on Chrome extension configuration.
  - Mitigation: verify OAuth redirect URL in Supabase provider settings.

## 8. Recommended Execution Order
1. P0.1 automatic sync/session refresh
2. P0.2 inline low-confidence UI
3. P0.4 logging hardening
4. P1.1 resolver productionization
5. P1.2 merchant overrides for demo determinism
6. P1.3 full 10-merchant QA run
7. P1.4 demo polish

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
- Extension auth/sync is automatic and resilient.
- Low-confidence flow is polished inline.
- Resolver and event logging are stable.
- Validation matrix shows 10/10 on fixed merchants.
- Demo can be run by a new operator with minimal setup friction.
