# CardPilot PRD (Handoff)

## 1. Product Summary
CardPilot is a Chrome extension plus companion web app that recommends the optimal credit card at ecommerce checkout based on category multipliers. It targets users with multiple US credit cards and provides transparent, AI-assisted recommendation explanations.

One-liner: **CardPilot helps shoppers optimize their credit cards at checkout.**

## 2. Problem
Consumers with multiple cards regularly miss rewards value because they do not know which card to use for a given merchant/category at checkout.

## 3. Goals
- Recommend the best card on standard checkout card forms.
- Show transparent explanation of recommendation math.
- Improve classification accuracy using AI category prediction + low-confidence follow-up.
- Support authenticated cloud-synced user card profiles.
- Log recommendation events for quality analysis.

## 4. Non-Goals (MVP)
- No autofill or payment execution.
- No Apple Pay / Google Pay / PayPal / Shop Pay flows.
- No PAN/CVV/expiry storage.
- No advanced rewards constraints (caps, quarterly activations, welcome bonuses).
- US-focused logic only.

## 5. Target Users
- General consumers with multiple cards.
- Power users with 5+ cards.

## 6. Platforms
- Chrome extension (MV3) for recommendation UI.
- Web app for onboarding, auth, and card management.

## 7. UX Requirements
- Floating widget near payment section (Simplify-like behavior).
- Primary recommendation shown.
- Show alternatives within 10% of top value (max 3).
- Confidence indicator:
  - High: >= 0.80
  - Medium: 0.60-0.79 (low-confidence badge)
  - Low: < 0.60 (prompt user to confirm category)
- Transparent explanation includes category, multiplier, points, and value estimate.

## 8. Recommendation Rules
- Inputs: merchant/domain, inferred category + confidence, optional checkout amount, user-owned cards.
- If amount detected: estimate points and value.
- If amount not detected: multiplier-based ranking fallback (amount=1 baseline).
- Rank by estimated cash value first, points second.
- Alternatives: score >= 90% of top score, up to 3 cards.

## 9. AI Scope (MVP)
Included:
- AI category classifier (with fallback heuristic).
- AI explanation generator.
- AI low-confidence follow-up prompt.

Deferred:
- Personalization from user behavior.
- Offer parsing from unstructured issuer data.

## 10. Auth and Data
- Auth methods: email/password and Google sign-in.
- Backend: Supabase.
- Store:
  - profile/user account
  - user-owned card products
  - recommendation events
- Do not store:
  - card numbers
  - CVV
  - expiry

## 11. Privacy/Policy Direction
Current product direction includes storing user data for future monetization analysis. Before public release, product/legal requirements must include explicit consent UX and policy disclosures.

## 12. Fixed Catalog and Demo Set
### Top 20 card catalog
Seeded in code + SQL (Chase/Amex/Citi/Capital One/BofA/etc.).

### Validation merchants (10)
- Amazon
- Walmart
- Target
- Best Buy
- Costco
- eBay
- Etsy
- Home Depot
- Nike
- Wayfair

## 13. Success Metrics
- Primary: top recommendation correctness 10/10 on validation merchant set.
- Secondary: ease-of-use feedback in demo.
- No hard latency SLA for MVP.

## 14. Current Build Status (as of handoff)
Implemented:
- Monorepo scaffold (`apps/web`, `apps/extension`, `packages/shared`, `supabase`).
- Shared engine for scoring + catalog + heuristics + AI stubs.
- Web onboarding pages (login/dashboard) and Supabase integration hooks.
- Extension checkout detection, floating widget, recommendation rendering.
- Extension popup auth config, email/password login, Google OAuth login.
- Supabase card sync from extension popup to `chrome.storage.sync`.
- Recommendation event logging path via extension background service worker.
- Web API route `/api/category-resolve` for AI+heuristic resolution with optional MCC fallback URL.

Known caveats:
- Extension currently syncs cards when user clicks popup actions (not automatic background refresh yet).
- Content script low-confidence prompt is basic (`prompt(...)` UX placeholder).
- Web build logs non-fatal Next workspace lockfile patch warnings in this environment.

## 15. Repos/Paths of Interest
- Shared logic: `packages/shared/src`
- Extension widget: `apps/extension/src/content.ts`
- Extension auth/sync: `apps/extension/src/popup.ts`, `apps/extension/src/supabase.ts`
- Extension logging: `apps/extension/src/background.ts`
- Web onboarding: `apps/web/app/login/page.tsx`, `apps/web/app/dashboard/page.tsx`
- Category API: `apps/web/app/api/category-resolve/route.ts`
- DB schema/seed: `supabase/schema.sql`, `supabase/seed.sql`
