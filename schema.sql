-- =====================================================================
-- Daily Mandi Price Board – Supabase schema (run ONCE in SQL Editor; safe to re-run)
-- All tables are prefixed mandi_ because this Supabase project is shared
-- with your other projects. Do NOT rename to generic names like "crops"/"admins".
-- =====================================================================

create table if not exists mandi_states (
  id serial primary key,
  name_en text not null unique, name_kn text, name_mr text
);

create table if not exists mandi_districts (
  id serial primary key,
  state_id int not null references mandi_states(id),
  name_en text not null, name_kn text, name_mr text,
  active boolean not null default true,
  unique (state_id, name_en)
);

create table if not exists mandi_markets (
  id serial primary key,
  district_id int not null references mandi_districts(id),
  name_en text not null, name_kn text, name_mr text,
  address text,
  pincode text check (pincode is null or pincode ~ '^[1-9][0-9]{5}$'),
  active boolean not null default true,
  unique (district_id, name_en)
);

create table if not exists mandi_crops (
  id serial primary key,
  name_en text not null unique,
  name_kn text not null, name_mr text not null,
  category text not null default 'Vegetable',
  active boolean not null default true
);

create table if not exists mandi_sources (
  id serial primary key,
  name text not null unique, url text
);

-- Admins: 'super' manages everything; 'district' admin enters prices ONLY for markets in their district.
create table if not exists mandi_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null default 'district' check (role in ('super','district')),
  district_id int references mandi_districts(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint district_admin_needs_district check (role = 'super' or district_id is not null)
);

create table if not exists mandi_prices (
  id bigserial primary key,
  crop_id int not null references mandi_crops(id),
  market_id int not null references mandi_markets(id),
  price_date date not null,
  variety text not null default 'Local',
  min_price numeric(10,2) not null check (min_price >= 0),
  max_price numeric(10,2) not null check (max_price >= 0 and max_price <= 1000000),
  modal_price numeric(10,2) not null check (modal_price >= 0),
  unit text not null default 'Quintal',
  source_id int references mandi_sources(id),
  entered_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint price_order check (min_price <= modal_price and modal_price <= max_price)
);
-- One record per crop + market + variety (case-insensitive) + date. History is kept, never overwritten.
create unique index if not exists mandi_prices_unique on mandi_prices (crop_id, market_id, lower(variety), price_date);
create index if not exists mandi_prices_crop_date on mandi_prices (crop_id, price_date desc);
create index if not exists mandi_prices_market_crop_date on mandi_prices (market_id, crop_id, price_date desc);

create table if not exists mandi_price_audit (
  id bigserial primary key,
  price_id bigint,
  action text not null,
  old_data jsonb, new_data jsonb,
  admin_id uuid,
  changed_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers
create or replace function mandi_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mandi_admins where user_id = auth.uid() and active);
$$;

create or replace function mandi_is_super() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mandi_admins where user_id = auth.uid() and active and role = 'super');
$$;

create or replace function mandi_can_manage_market(mid int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from mandi_admins a
    left join mandi_markets m on m.id = mid
    where a.user_id = auth.uid() and a.active
      and (a.role = 'super' or (a.role = 'district' and m.district_id = a.district_id))
  );
$$;

-- ---------------------------------------------------------------- triggers
create or replace function mandi_prices_before() returns trigger
language plpgsql set search_path = public as $$
begin
  new.variety := coalesce(nullif(btrim(new.variety), ''), 'Local');
  if new.price_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Price date % is in the future', new.price_date using errcode = 'P0001';
  end if;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.entered_by := coalesce(auth.uid(), new.entered_by);
    new.created_at := now();
  else
    new.entered_by := old.entered_by;   -- cannot be forged on update
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

drop trigger if exists trg_mandi_prices_before on mandi_prices;
create trigger trg_mandi_prices_before before insert or update on mandi_prices
for each row execute function mandi_prices_before();

create or replace function mandi_prices_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into mandi_price_audit (price_id, action, old_data, new_data, admin_id)
  values (coalesce(new.id, old.id), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          auth.uid());
  return null;
end $$;

drop trigger if exists trg_mandi_prices_audit on mandi_prices;
create trigger trg_mandi_prices_audit after insert or update or delete on mandi_prices
for each row execute function mandi_prices_audit();

-- ---------------------------------------------------------------- RLS
alter table mandi_states      enable row level security;
alter table mandi_districts   enable row level security;
alter table mandi_markets     enable row level security;
alter table mandi_crops       enable row level security;
alter table mandi_sources     enable row level security;
alter table mandi_admins      enable row level security;
alter table mandi_prices      enable row level security;
alter table mandi_price_audit enable row level security;

do $$
declare t text;
begin
  -- drop old policies so the script is re-runnable
  for t in select policyname || ' on ' || tablename from pg_policies where schemaname = 'public' and tablename like 'mandi\_%' loop
    execute 'drop policy if exists ' || split_part(t,' on ',1) || ' on ' || split_part(t,' on ',2);
  end loop;
end $$;

-- Public (farmers, no login) can READ master data and prices.
create policy states_read  on mandi_states    for select using (true);
create policy sources_read on mandi_sources   for select using (true);
create policy districts_read on mandi_districts for select using (active or mandi_is_admin());
create policy markets_read   on mandi_markets   for select using (active or mandi_is_admin());
create policy crops_read     on mandi_crops     for select using (active or mandi_is_admin());
create policy prices_read    on mandi_prices    for select using (true);

-- Master data: super admin only.
create policy states_write    on mandi_states    for all using (mandi_is_super()) with check (mandi_is_super());
create policy sources_write   on mandi_sources   for all using (mandi_is_super()) with check (mandi_is_super());
create policy districts_write on mandi_districts for all using (mandi_is_super()) with check (mandi_is_super());
create policy markets_write   on mandi_markets   for all using (mandi_is_super()) with check (mandi_is_super());
create policy crops_write     on mandi_crops     for all using (mandi_is_super()) with check (mandi_is_super());

-- Prices: admins only, and only for markets in their area.
create policy prices_insert on mandi_prices for insert with check (mandi_can_manage_market(market_id));
create policy prices_update on mandi_prices for update using (mandi_can_manage_market(market_id)) with check (mandi_can_manage_market(market_id));
create policy prices_delete on mandi_prices for delete using (mandi_can_manage_market(market_id));

-- Admin table: you can see yourself; super admin sees and manages all.
create policy admins_read  on mandi_admins for select using (user_id = auth.uid() or mandi_is_super());
create policy admins_write on mandi_admins for all using (mandi_is_super()) with check (mandi_is_super());

-- Audit: super sees all, district admin sees own actions. No client insert (trigger only).
create policy audit_read on mandi_price_audit for select using (mandi_is_super() or admin_id = auth.uid());

-- ---------------------------------------------------------------- master seed (real names, no prices)
insert into mandi_states (name_en, name_kn, name_mr) values
  ('Karnataka','ಕರ್ನಾಟಕ','कर्नाटक'), ('Maharashtra','ಮಹಾರಾಷ್ಟ್ರ','महाराष्ट्र')
on conflict (name_en) do nothing;

insert into mandi_districts (state_id, name_en, name_kn, name_mr)
select s.id, d.en, d.kn, d.mr from (values
  ('Karnataka','Belagavi','ಬೆಳಗಾವಿ','बेळगाव'),
  ('Karnataka','Dharwad','ಧಾರವಾಡ','धारवाड'),
  ('Karnataka','Bagalkot','ಬಾಗಲಕೋಟೆ','बागलकोट'),
  ('Karnataka','Vijayapura','ವಿಜಯಪುರ','विजयपूर'),
  ('Maharashtra','Kolhapur','ಕೊಲ್ಹಾಪುರ','कोल्हापूर'),
  ('Maharashtra','Sangli','ಸಾಂಗ್ಲಿ','सांगली')
) as d(st, en, kn, mr) join mandi_states s on s.name_en = d.st
on conflict (state_id, name_en) do nothing;

insert into mandi_markets (district_id, name_en, name_kn, name_mr)
select d.id, m.en, m.kn, m.mr from (values
  ('Belagavi','Belagavi APMC','ಬೆಳಗಾವಿ ಎಪಿಎಂಸಿ','बेळगाव एपीएमसी'),
  ('Belagavi','Gokak APMC','ಗೋಕಾಕ ಎಪಿಎಂಸಿ','गोकाक एपीएमसी'),
  ('Belagavi','Bailhongal APMC','ಬೈಲಹೊಂಗಲ ಎಪಿಎಂಸಿ','बैलहोंगल एपीएमसी'),
  ('Belagavi','Athani APMC','ಅಥಣಿ ಎಪಿಎಂಸಿ','अथणी एपीएमसी'),
  ('Belagavi','Chikkodi APMC','ಚಿಕ್ಕೋಡಿ ಎಪಿಎಂಸಿ','चिक्कोडी एपीएमसी'),
  ('Dharwad','Hubballi APMC','ಹುಬ್ಬಳ್ಳಿ ಎಪಿಎಂಸಿ','हुबळी एपीएमसी'),
  ('Dharwad','Dharwad APMC','ಧಾರವಾಡ ಎಪಿಎಂಸಿ','धारवाड एपीएमसी'),
  ('Bagalkot','Bagalkot APMC','ಬಾಗಲಕೋಟೆ ಎಪಿಎಂಸಿ','बागलकोट एपीएमसी'),
  ('Vijayapura','Vijayapura APMC','ವಿಜಯಪುರ ಎಪಿಎಂಸಿ','विजयपूर एपीएमसी'),
  ('Kolhapur','Kolhapur APMC','ಕೊಲ್ಹಾಪುರ ಎಪಿಎಂಸಿ','कोल्हापूर एपीएमसी'),
  ('Sangli','Sangli APMC','ಸಾಂಗ್ಲಿ ಎಪಿಎಂಸಿ','सांगली एपीएमसी')
) as m(dist, en, kn, mr) join mandi_districts d on d.name_en = m.dist
on conflict (district_id, name_en) do nothing;

insert into mandi_crops (name_en, name_kn, name_mr, category) values
  ('Onion','ಈರುಳ್ಳಿ','कांदा','Vegetable'),
  ('Tomato','ಟೊಮೆಟೊ','टोमॅटो','Vegetable'),
  ('Potato','ಆಲೂಗಡ್ಡೆ','बटाटा','Vegetable'),
  ('Green Chilli','ಹಸಿ ಮೆಣಸಿನಕಾಯಿ','हिरवी मिरची','Vegetable'),
  ('Maize','ಮೆಕ್ಕೆಜೋಳ','मका','Cereal'),
  ('Wheat','ಗೋಧಿ','गहू','Cereal'),
  ('Rice','ಅಕ್ಕಿ','तांदूळ','Cereal'),
  ('Jowar','ಜೋಳ','ज्वारी','Cereal'),
  ('Groundnut','ಶೇಂಗಾ','भुईमूग शेंग','Oilseed'),
  ('Soybean','ಸೋಯಾಬೀನ್','सोयाबीन','Oilseed'),
  ('Cotton','ಹತ್ತಿ','कापूस','Fibre'),
  ('Turmeric','ಅರಿಶಿನ','हळद','Spice'),
  ('Sugarcane','ಕಬ್ಬು','ऊस','Cash crop')
on conflict (name_en) do nothing;

insert into mandi_sources (name, url) values
  ('AGMARKNET','https://agmarknet.gov.in'),
  ('APMC notice board',null),
  ('data.gov.in mandi dataset','https://data.gov.in'),
  ('e-NAM','https://enam.gov.in'),
  ('DEMO – not real',null)
on conflict (name) do nothing;

-- ---------------------------------------------------------------- Data API privileges
-- Newer Supabase projects do NOT auto-grant table access to the API roles. Without these
-- lines the site fails with "permission denied for table" (42501) even though RLS is fine.
-- RLS above still decides WHO can do WHAT; grants only let the policies be evaluated.
grant usage on schema public to anon, authenticated;
grant select on mandi_states, mandi_districts, mandi_markets, mandi_crops, mandi_sources, mandi_prices to anon;
grant select, insert, update, delete on mandi_states, mandi_districts, mandi_markets, mandi_crops, mandi_sources,
      mandi_prices, mandi_admins to authenticated;
grant select on mandi_price_audit to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function mandi_is_admin(), mandi_is_super(), mandi_can_manage_market(int) to anon, authenticated;
notify pgrst, 'reload schema';
