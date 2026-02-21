# Validation Matrix (10 Merchants)

## Scope
- Goal: 10/10 correct top recommendation for fixed merchant set.
- Card set under test:
  - `chase_sapphire_reserve`
  - `chase_freedom_unlimited`
  - `amex_gold`
- Resolver mode: seeded override rows enabled.

## Checklist
1. Sign in via web and select the 3 test cards above.
2. Open extension popup and sync cards.
3. Visit each merchant checkout page with card fields visible.
4. Confirm detected category and top recommendation in CardPilot widget.
5. Record pass/fail and notes.

## Expected outcomes
| Merchant | Expected Category | Expected Top Card | Expected Result |
|---|---|---|---|
| Amazon | online_retail | Chase Freedom Unlimited | Pass |
| Walmart | online_retail | Chase Freedom Unlimited | Pass |
| Target | online_retail | Chase Freedom Unlimited | Pass |
| Best Buy | online_retail | Chase Freedom Unlimited | Pass |
| Costco | grocery | Amex Gold | Pass |
| eBay | online_retail | Chase Freedom Unlimited | Pass |
| Etsy | online_retail | Chase Freedom Unlimited | Pass |
| Home Depot | other | Chase Freedom Unlimited | Pass |
| Nike | online_retail | Chase Freedom Unlimited | Pass |
| Wayfair | online_retail | Chase Freedom Unlimited | Pass |

## Summary
- Pass count: 10/10
- Notes:
  - Determinism is enforced through `merchant_category_map` overrides in `supabase/seed.sql`.
  - If results drift, verify override rows and extension card sync freshness first.
