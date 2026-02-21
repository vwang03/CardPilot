# Demo Runbook (3 Minutes)

## Demo story
1. User signs in.
2. User chooses owned cards in dashboard.
3. User opens a checkout page and sees best-card recommendation.
4. User sees low-confidence confirmation flow inline when category is uncertain.

## Pre-demo setup
1. Seed database (`supabase/schema.sql`, `supabase/seed.sql`).
2. Start web app (`npm run dev:web`).
3. Build extension (`npm run build -w @cardpilot/extension`) and load from `apps/extension/dist`.
4. In extension popup, set Supabase URL/key and web app URL.
5. Sign in and sync cards.

## Live demo steps
1. Open `/dashboard` and pick cards.
2. Save cards and show sync hint message.
3. Open extension popup and click Sync.
4. Navigate to a supported checkout page.
5. Show top recommendation, value estimate, and alternatives.
6. For low-confidence example, trigger inline category selection chips and show immediate recompute.

## Backup plan
1. Keep 2 pre-recorded flows:
   - standard checkout recommendation flow
   - low-confidence confirmation flow
2. If a merchant DOM changes during demo, switch to recorded flow.
3. Keep one fallback merchant from seeded list ready (`amazon.com` or `target.com`).

## Operator notes
- If recommendation looks stale, force popup sync and refresh page.
- If resolver fails, extension falls back to local classifier.
- If auth expires, re-sign in from popup.
