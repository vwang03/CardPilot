# Merchant Override Management

## Purpose
Use `merchant_category_map` overrides to force deterministic category resolution for critical domains.

## Data model
- Table: `public.merchant_category_map`
- Required fields for override rows:
  - `merchant_domain`
  - `merchant_name`
  - `category`
  - `confidence`
  - `source = 'override'`

## Current seeded overrides
Seeded in `supabase/seed.sql` for demo domains:
- `amazon.com`
- `walmart.com`
- `target.com`
- `bestbuy.com`
- `costco.com`
- `ebay.com`
- `etsy.com`
- `homedepot.com`
- `nike.com`
- `wayfair.com`

## Add or update an override
```sql
insert into public.merchant_category_map (merchant_domain, merchant_name, category, confidence, source)
values ('example.com', 'Example', 'online_retail', 0.99, 'override')
on conflict (merchant_domain) do update set
  merchant_name = excluded.merchant_name,
  category = excluded.category,
  confidence = excluded.confidence,
  source = excluded.source;
```

## Remove an override
```sql
delete from public.merchant_category_map
where merchant_domain = 'example.com'
  and source = 'override';
```

## Resolver precedence
`/api/category-resolve` now resolves in this order:
1. Domain override (`source='override'`)
2. AI classifier
3. MCC fallback (if AI confidence is low)
4. Heuristic fallback

High-confidence non-override results are cached back into `merchant_category_map` as `source='cache'`.
