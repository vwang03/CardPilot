insert into public.cards_catalog (card_key, display_name, issuer, network, reward_currency, multipliers)
values
  ('chase_sapphire_reserve','Chase Sapphire Reserve','chase','visa','UR','{"travel":3,"dining":3,"other":1}'),
  ('chase_sapphire_preferred','Chase Sapphire Preferred','chase','visa','UR','{"travel":2,"dining":3,"other":1}'),
  ('chase_freedom_unlimited','Chase Freedom Unlimited','chase','visa','UR','{"dining":3,"drugstore":3,"other":1.5}'),
  ('chase_freedom_flex','Chase Freedom Flex','chase','mastercard','UR','{"dining":3,"drugstore":3,"other":1}'),
  ('amex_gold','American Express Gold','amex','amex','MR','{"dining":4,"grocery":4,"other":1}'),
  ('amex_platinum','American Express Platinum','amex','amex','MR','{"travel":5,"other":1}'),
  ('amex_blue_cash_preferred','Blue Cash Preferred','amex','amex','CASHBACK','{"grocery":6,"gas":3,"other":1}'),
  ('amex_blue_cash_everyday','Blue Cash Everyday','amex','amex','CASHBACK','{"grocery":3,"gas":3,"online_retail":3,"other":1}'),
  ('capital_one_venture_x','Capital One Venture X','capital_one','visa','C1','{"travel":2,"other":2}'),
  ('capital_one_venture','Capital One Venture Rewards','capital_one','visa','C1','{"other":2}'),
  ('capital_one_savor','Capital One Savor','capital_one','mastercard','CASHBACK','{"dining":3,"grocery":3,"other":1}'),
  ('citi_strata_premier','Citi Strata Premier','citi','mastercard','TYP','{"travel":3,"dining":3,"grocery":3,"gas":3,"other":1}'),
  ('citi_double_cash','Citi Double Cash','citi','mastercard','TYP','{"other":2}'),
  ('citi_custom_cash','Citi Custom Cash','citi','mastercard','TYP','{"other":1}'),
  ('wells_fargo_autograph','Wells Fargo Autograph','other','visa','CASHBACK','{"travel":3,"dining":3,"gas":3,"other":1}'),
  ('wells_fargo_active_cash','Wells Fargo Active Cash','other','visa','CASHBACK','{"other":2}'),
  ('discover_it_cash_back','Discover it Cash Back','other','discover','CASHBACK','{"other":1}'),
  ('boa_customized_cash','Bank of America Customized Cash Rewards','other','visa','CASHBACK','{"online_retail":3,"gas":3,"dining":2,"other":1}'),
  ('boa_unlimited_cash','Bank of America Unlimited Cash Rewards','other','visa','CASHBACK','{"other":1.5}'),
  ('us_bank_altitude_reserve','U.S. Bank Altitude Reserve','other','visa','CASHBACK','{"travel":3,"other":1}')
on conflict (card_key) do update set
  display_name = excluded.display_name,
  issuer = excluded.issuer,
  network = excluded.network,
  reward_currency = excluded.reward_currency,
  multipliers = excluded.multipliers,
  active = true;

insert into public.merchant_category_map (merchant_domain, merchant_name, category, confidence, source)
values
  ('amazon.com', 'Amazon', 'online_retail', 0.99, 'override'),
  ('walmart.com', 'Walmart', 'online_retail', 0.99, 'override'),
  ('target.com', 'Target', 'online_retail', 0.99, 'override'),
  ('bestbuy.com', 'Best Buy', 'online_retail', 0.99, 'override'),
  ('costco.com', 'Costco', 'grocery', 0.99, 'override'),
  ('ebay.com', 'eBay', 'online_retail', 0.99, 'override'),
  ('etsy.com', 'Etsy', 'online_retail', 0.99, 'override'),
  ('homedepot.com', 'Home Depot', 'other', 0.99, 'override'),
  ('nike.com', 'Nike', 'online_retail', 0.99, 'override'),
  ('wayfair.com', 'Wayfair', 'online_retail', 0.99, 'override')
on conflict (merchant_domain) do update set
  merchant_name = excluded.merchant_name,
  category = excluded.category,
  confidence = excluded.confidence,
  source = excluded.source;
