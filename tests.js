/* Run: node tests.js  – offline tests of logic, translations, wiring and schema rules. */
const fs = require("fs"), assert = require("assert");
const U = require("./utils.js"), I = require("./i18n.js");
let pass = 0, fail = 0;
function T(name, fn) { try { fn(); pass++; console.log("PASS", name); } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } }
const ok = { crop_id: 1, market_id: 1, price_date: "2026-12-10", variety: "Local", min_price: 1500, max_price: 2500, modal_price: 2000 };
const today = "2026-12-14";

T("valid price accepted", () => assert.deepStrictEqual(U.validatePrice(ok, today), []));
T("negative price rejected", () => assert(U.validatePrice({ ...ok, min_price: -1 }, today).includes("err_negative")));
T("min > max rejected", () => assert(U.validatePrice({ ...ok, min_price: 3000 }, today).includes("err_min_max")));
T("modal above max rejected", () => assert(U.validatePrice({ ...ok, modal_price: 2600 }, today).includes("err_modal")));
T("modal below min rejected", () => assert(U.validatePrice({ ...ok, modal_price: 1400 }, today).includes("err_modal")));
T("future date rejected", () => assert(U.validatePrice({ ...ok, price_date: "2026-12-15" }, today).includes("err_future")));
T("blank/NaN price rejected", () => assert(U.validatePrice({ ...ok, max_price: "" }, today).includes("err_number")));
T("missing crop/market rejected", () => { const e = U.validatePrice({ ...ok, crop_id: null, market_id: null }, today); assert(e.includes("err_crop") && e.includes("err_market")); });
T("blank variety rejected", () => assert(U.validatePrice({ ...ok, variety: "  " }, today).includes("err_variety")));
T("absurd price rejected", () => assert(U.validatePrice({ ...ok, max_price: 5e6 }, today).includes("err_too_high")));
T("equal min=modal=max allowed", () => assert.deepStrictEqual(U.validatePrice({ ...ok, min_price: 2000, max_price: 2000 }, today), []));
T("string numbers from form OK", () => assert.deepStrictEqual(U.validatePrice({ ...ok, min_price: "1500", max_price: "2500", modal_price: "2000" }, today), []));

T("freshness today/recent/stale/none", () => {
  assert.strictEqual(U.freshness("2026-12-14", today).status, "today");
  assert.strictEqual(U.freshness("2026-12-12", today).status, "recent");
  assert.strictEqual(U.freshness("2026-12-01", today).status, "stale");
  assert.strictEqual(U.freshness(null, today).status, "none");
});
T("addDays crosses month/year", () => { assert.strictEqual(U.addDays("2026-12-31", 1), "2027-01-01"); assert.strictEqual(U.addDays("2026-03-01", -1), "2026-02-28"); });
T("todayIST uses IST not UTC", () => assert.strictEqual(U.todayIST(new Date("2026-12-13T19:00:00Z")), "2026-12-14"));

const rows = [
  { crop_id: 1, market_id: 1, variety: "Local", price_date: "2026-12-10", modal_price: 2000, min_price: 1500, max_price: 2500 },
  { crop_id: 1, market_id: 1, variety: "local", price_date: "2026-12-12", modal_price: 2100, min_price: 1600, max_price: 2600 },
  { crop_id: 1, market_id: 2, variety: "Local", price_date: "2026-12-12", modal_price: 2300, min_price: 1700, max_price: 2800 },
  { crop_id: 1, market_id: 3, variety: "Local", price_date: "2026-12-09", modal_price: 1900, min_price: 1400, max_price: 2300 }];
T("latestPerMarket keeps newest, case-insensitive variety, sorted desc", () => {
  const l = U.latestPerMarket(rows); assert.strictEqual(l.length, 3);
  assert.deepStrictEqual(l.map(r => r.modal_price), [2300, 2100, 1900]);
});
T("compareStats finds hi/lo/spread/mixed dates", () => {
  const s = U.compareStats(U.latestPerMarket(rows)); assert.strictEqual(s.highest.market_id, 2); assert.strictEqual(s.lowest.market_id, 3);
  assert.strictEqual(s.spread, 400); assert.strictEqual(s.mixedDates, true);
});
T("compareStats empty -> null", () => assert.strictEqual(U.compareStats([]), null));
T("lastNDates returns last 7 ascending", () => {
  const r = []; for (let i = 1; i <= 10; i++) r.push({ price_date: "2026-12-" + String(i).padStart(2, "0"), min_price: 1, max_price: 3, modal_price: i });
  const p = U.lastNDates(r, 7); assert.strictEqual(p.length, 7); assert.strictEqual(p[0].date, "2026-12-04"); assert.strictEqual(p[6].date, "2026-12-10");
});
T("lastNDates with <7 days does not invent data", () => assert.strictEqual(U.lastNDates(rows, 7).length, 3));
T("trendDirection", () => {
  assert.strictEqual(U.trendDirection([{ modal: 100 }, { modal: 110 }]), "up"); assert.strictEqual(U.trendDirection([{ modal: 100 }, { modal: 90 }]), "down");
  assert.strictEqual(U.trendDirection([{ modal: 100 }, { modal: 101 }]), "stable"); assert.strictEqual(U.trendDirection([{ modal: 1 }]), "insufficient");
});
T("formatINR Indian grouping", () => assert.strictEqual(U.formatINR(1234567), "₹12,34,567"));
T("escapeHtml blocks XSS", () => assert.strictEqual(U.escapeHtml('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;"));
T("friendlyDbError mapping", () => { assert.strictEqual(U.friendlyDbError({ code: "23505" }), "err_duplicate"); assert.strictEqual(U.friendlyDbError({ code: "42501" }), "err_rls"); });

T("all 3 languages have identical farmer keys", () => {
  const en = Object.keys(I.DICT.en).filter(k => !k.startsWith("err_") || k === "err_load");
  for (const l of ["kn", "mr"]) { const miss = en.filter(k => !I.DICT[l][k]); assert.deepStrictEqual(miss, [], l + " missing " + miss); }
});
T("placeholders {d}/{n} preserved in translations", () => {
  for (const k of Object.keys(I.DICT.en)) for (const ph of ["{d}", "{n}"]) if (I.DICT.en[k].includes(ph)) for (const l of ["kn", "mr"]) assert(I.DICT[l][k].includes(ph), l + ":" + k);
});
T("kn/mr strings actually use their scripts", () => {
  assert(/[\u0C80-\u0CFF]/.test(I.DICT.kn.brand)); assert(/[\u0900-\u097F]/.test(I.DICT.mr.brand));
  for (const k of Object.keys(I.DICT.kn)) if (!k.startsWith("err_")) assert(/[\u0C80-\u0CFF]/.test(I.DICT.kn[k]), "kn " + k);
  for (const k of Object.keys(I.DICT.mr)) if (!k.startsWith("err_")) assert(/[\u0900-\u097F]/.test(I.DICT.mr[k]), "mr " + k);
});
T("t() interpolates and falls back to English", () => { assert.strictEqual(I.t("trend_few", { n: 3 }), "Only 3 day(s) of data available"); assert.strictEqual(I.t("nope"), "nope"); });

const idsIn = f => new Set([...fs.readFileSync(f, "utf8").matchAll(/id="([^"]+)"/g)].map(m => m[1]));
T("every $('id') used in app.js exists in index.html", () => {
  const have = idsIn("index.html"), used = [...fs.readFileSync("app.js", "utf8").matchAll(/\$\("([A-Za-z]+)"\)/g)].map(m => m[1]);
  const dynamic = new Set(["trendChart"]); const miss = used.filter(i => !have.has(i) && !dynamic.has(i)); assert.deepStrictEqual([...new Set(miss)], []);
});
T("every static $('id') in admin.js exists in admin.html or is generated", () => {
  const have = idsIn("admin.html"), js = fs.readFileSync("admin.js", "utf8"), gen = new Set([...js.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const used = [...js.matchAll(/\$\("([A-Za-z_]+)"\)/g)].map(m => m[1]).filter(i => !i.startsWith("f_"));
  assert.deepStrictEqual([...new Set(used.filter(i => !have.has(i) && !gen.has(i)))], []);
});
T("no inline event handlers / eval (CSP-safe)", () => {
  for (const f of ["index.html", "admin.html", "app.js", "admin.js"]) { const s = fs.readFileSync(f, "utf8"); assert(!/\son(click|change|submit|load)=/i.test(s), f); assert(!/\beval\(|new Function\(/.test(s), f); }
});
T("no secret/service_role key shipped", () => { for (const f of fs.readdirSync(".")) if (/\.(js|html|md|sql)$/.test(f) && f !== "tests.js" && f !== "browser_test.js") { const body = fs.readFileSync(f, "utf8").split("\n").filter(l => !/never/i.test(l)).join("\n"); assert(!/service_role|sb_secret_/.test(body), f); } });
T("config has URL + publishable key", () => { const c = fs.readFileSync("config.js", "utf8"); assert(c.includes("https://vzprezfryvhqbuufravo.supabase.co") && c.includes("sb_publishable_")); });
T("CSP connect-src matches the Supabase host", () => { for (const f of ["index.html", "admin.html"]) assert(fs.readFileSync(f, "utf8").includes("connect-src https://vzprezfryvhqbuufravo.supabase.co")); });
T("every table queried in JS exists in schema.sql", () => {
  const sql = fs.readFileSync("schema.sql", "utf8"), made = new Set([...sql.matchAll(/create table if not exists (\w+)/g)].map(m => m[1]));
  const used = new Set([...(fs.readFileSync("app.js", "utf8") + fs.readFileSync("admin.js", "utf8")).matchAll(/"(mandi_[a-z_]+)"/g)].map(m => m[1]));
  for (const u of used) assert(made.has(u), u);
});
T("schema: RLS enabled on all tables + price rules present", () => {
  const sql = fs.readFileSync("schema.sql", "utf8"), made = [...sql.matchAll(/create table if not exists (\w+)/g)].map(m => m[1]);
  for (const t of made) assert(new RegExp("alter table " + t + "\\s+enable row level security").test(sql), t);
  for (const k of ["price_order", "mandi_prices_unique", "lower(variety)", "mandi_can_manage_market", "mandi_prices_audit", "Asia/Kolkata"]) assert(sql.includes(k), k);
  assert(!/create policy \w+ on mandi_prices for (insert|update|delete) [^;]*to anon/.test(sql));
});
T("schema: explicit API grants present", () => { const sql = fs.readFileSync("schema.sql", "utf8"); for (const k of ["grant usage on schema public to anon", "grant select on mandi_states", "notify pgrst"]) assert(sql.includes(k), k); });
T("schema: balanced parentheses and $$ blocks", () => {
  const sql = fs.readFileSync("schema.sql", "utf8").replace(/--.*$/gm, "").replace(/'[^']*'/g, "''");
  assert.strictEqual((sql.match(/\(/g) || []).length, (sql.match(/\)/g) || []).length); assert.strictEqual((sql.match(/\$\$/g) || []).length % 2, 0);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
