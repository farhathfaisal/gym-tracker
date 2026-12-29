-- Food log, body weight and optional calorie target.
-- Additive only: no existing table is changed.
-- Same access model as the other gym tables: RLS on with no policies, so only
-- the server's service role can read or write.

create table public.gym_food_entries (
  id uuid primary key,
  date date not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  portion text check (char_length(portion) <= 200),
  calories integer not null check (calories between 0 and 10000),
  source text not null check (source in ('manual', 'text', 'photo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gym_food_entries_date_idx on public.gym_food_entries (date);

create table public.gym_body_weights (
  date date primary key,
  weight_kg numeric(5, 2) not null check (weight_kg between 20 and 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.gym_nutrition_settings (
  id smallint primary key default 1 check (id = 1),
  calorie_target integer check (calorie_target between 1 and 20000),
  updated_at timestamptz not null default now()
);

alter table public.gym_food_entries enable row level security;
alter table public.gym_body_weights enable row level security;
alter table public.gym_nutrition_settings enable row level security;

revoke all on public.gym_food_entries from anon, authenticated;
revoke all on public.gym_body_weights from anon, authenticated;
revoke all on public.gym_nutrition_settings from anon, authenticated;

grant select, insert, update, delete on public.gym_food_entries to service_role;
grant select, insert, update, delete on public.gym_body_weights to service_role;
grant select, insert, update, delete on public.gym_nutrition_settings to service_role;
