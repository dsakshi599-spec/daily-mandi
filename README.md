# Daily Mandi Price Board

Multilingual (ಕನ್ನಡ / English / मराठी) APMC crop-price website. Static HTML/CSS/JS + Supabase (Postgres, Auth, RLS). No build step.

## Deploy in 6 steps
1. Supabase → SQL Editor → paste **schema.sql** → Run. (All tables are prefixed `mandi_` because this Supabase project is shared with your other projects.)
2. Supabase → Authentication → Users → **Add user** (your email + strong password, tick auto-confirm).
3. SQL Editor, make yourself super admin:
   ```sql
   insert into mandi_admins (user_id, full_name, email, role)
   select id, 'Your Name', email, 'super' from auth.users where email = 'you@example.com';
   ```
4. District admin (area-limited): add another Auth user, then log in as super admin → Admins tab → paste the user's UUID, choose role *District admin* + district. They can enter/edit prices **only for markets in that district** (enforced by the database, not by the UI).
5. Optional for viva: run **demo_seed.sql** for 10 days of fake prices (tagged `DEMO – not real`, shown with a red badge). Delete them before real use (command is inside the file).
6. Push all files (flat, repo root) to GitHub → import in Vercel. Open `/admin.html` for the admin login. Farmer site is `/index.html`.

`config.js` already holds your Supabase URL and publishable key. Never put the secret/service_role key in any file.

## What is built (FR01–FR14)
Three languages incl. crop/district/market names · public search by crop/district/market/date · min/max/modal prices · market comparison with highest/lowest and mixed-date warning · last-7-reporting-dates trend chart + table · freshness badge on every price ("Today's price" vs "reported N days ago"; never silently shows an old price as today) · mobile-first layout · admin login, dashboard (markets NOT updated today), price entry/edit/delete, crop/market/district/admin masters, price history, audit log · DB rules: min ≤ modal ≤ max, no negatives, no duplicates (case-insensitive variety), no future dates (IST), history never overwritten.

## Tests
`node tests.js` – 37 offline checks (validation, comparison, trend, freshness, translations, schema/RLS, XSS escaping, CSP-safety).
`node browser_test.js` – 30 real-browser checks against a fake Supabase (needs puppeteer; optional).
**Not tested here:** the live Supabase project (no network in the build sandbox) and the SQL (no Postgres in the sandbox). Run the checklist below once after step 3.

## 5-minute live checklist
1. Farmer home loads, district dropdown has Belagavi. 2. Admin login with a wrong password fails. 3. Log in, save a price. 4. Save it again → "already exists". 5. Modal above max → rejected. 6. Open `index.html` in a private window → the price shows. 7. In a private window, DevTools console: an anonymous insert into `mandi_prices` must fail (RLS).

## Known limits (be honest in your viva)
- Prices are manual entry; no AGMARKNET import yet (Phase 2). Without real data this is a demo, not a product.
- Admin screens are English-only by design. No SMS/WhatsApp/GPS/voice.
- Kannada/Marathi crop and market names must be reviewed by a native speaker before submission.
- `color-mix()` row highlight needs a 2023+ browser; older WebViews just lose the highlight.
