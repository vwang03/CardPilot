# CardPilot MVP

CardPilot helps shoppers optimize their credit cards at checkout.

## Monorepo layout

- `apps/web`: Next.js onboarding and account management app.
- `apps/extension`: Chrome MV3 extension with checkout detection + floating recommendation widget.
- `packages/shared`: recommendation engine, top-20 card catalog, and merchant heuristics.
- `supabase`: SQL schema + seed scripts.

## Quick start

1. Install dependencies:
   - `npm install`
2. Configure web environment variables in `apps/web/.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL=...`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=...`
3. Run web app:
   - `npm run dev:web`
4. Build extension:
   - `npm run build -w @cardpilot/extension`
5. Load unpacked extension from:
   - `apps/extension/dist`
6. Open extension popup and configure:
   - Supabase URL
   - Supabase anon key
   - Optional web app URL (for `/api/category-resolve` resolver)
   - Email/password to sign in and sync cards

## Notes

- Extension syncs `user_cards` from Supabase to `chrome.storage.sync` after sign-in.
- Content script logs recommendation events through the background service worker.
- Category detection uses extension-local AI fallback and can call web API resolver (`/api/category-resolve`) when configured.
