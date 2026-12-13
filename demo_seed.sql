-- OPTIONAL. Fake demo prices so the 7-day chart and comparison have something to show
-- during your viva. Every row is tagged source 'DEMO – not real' and the website shows
-- a red "Demo data" badge on it. DELETE before any real use:
--   delete from mandi_prices where source_id = (select id from mandi_sources where name = 'DEMO – not real');
insert into mandi_prices (crop_id, market_id, price_date, variety, min_price, max_price, modal_price, source_id)
select c.id, m.id, d::date, 'Local',
       base - 400 + jitter, base + 500 + jitter, base + jitter,
       (select id from mandi_sources where name = 'DEMO – not real')
from mandi_crops c
cross join mandi_markets m
cross join generate_series((now() at time zone 'Asia/Kolkata')::date - 9, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d
cross join lateral (select case c.name_en when 'Onion' then 2000 when 'Tomato' then 1500 when 'Potato' then 1800
                                         when 'Maize' then 2100 when 'Jowar' then 3200 else 0 end as base) b
cross join lateral (select ((abs(hashtext(c.name_en || m.name_en || d::text)) % 41) - 20) * 10 as jitter) j
where b.base > 0
on conflict do nothing;
