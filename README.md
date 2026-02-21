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

## Notes

- Current extension content script uses demo cards if user card sync is unavailable.
- Category detection currently starts with domain heuristics and can be extended with AI + MCC fallback.
- Recommendation logic returns top card + up to 3 alternatives within 10% of top value.
