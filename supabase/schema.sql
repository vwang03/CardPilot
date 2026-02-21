create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists profile_version bigint not null default 0;

create table if not exists public.cards_catalog (
  id uuid primary key default gen_random_uuid(),
  card_key text unique not null,
  display_name text not null,
  issuer text not null,
  network text not null,
  reward_currency text not null,
  multipliers jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_catalog_id uuid not null references public.cards_catalog(id),
  nickname text,
  custom_multipliers jsonb,
  created_at timestamptz not null default now(),
  unique(user_id, card_catalog_id)
);

create table if not exists public.merchant_category_map (
  id uuid primary key default gen_random_uuid(),
  merchant_domain text,
  merchant_name text not null,
  category text not null,
  confidence numeric not null default 0.7,
  source text not null default 'heuristic',
  created_at timestamptz not null default now()
);

create unique index if not exists merchant_category_map_domain_key
  on public.merchant_category_map (merchant_domain);

create table if not exists public.recommendation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  merchant_name text,
  merchant_domain text,
  detected_category text,
  confidence numeric,
  recommended_card_key text,
  alternatives jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.user_cards enable row level security;
alter table public.cards_catalog enable row level security;
alter table public.merchant_category_map enable row level security;
alter table public.recommendation_events enable row level security;

create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

create policy "cards_catalog_read_auth" on public.cards_catalog for select using (auth.role() = 'authenticated');
create policy "merchant_category_read_auth" on public.merchant_category_map for select using (auth.role() = 'authenticated');

create policy "user_cards_select_own" on public.user_cards for select using (auth.uid() = user_id);
create policy "user_cards_insert_own" on public.user_cards for insert with check (auth.uid() = user_id);
create policy "user_cards_update_own" on public.user_cards for update using (auth.uid() = user_id);
create policy "user_cards_delete_own" on public.user_cards for delete using (auth.uid() = user_id);

create policy "events_select_own" on public.recommendation_events for select using (auth.uid() = user_id);
create policy "events_insert_own" on public.recommendation_events for insert with check (auth.uid() = user_id);
