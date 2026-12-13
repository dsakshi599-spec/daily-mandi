/* Farmer portal – public, read-only. Writes are impossible here: RLS blocks anon writes. */
(function () {
  "use strict";
  var U = window.MandiUtils, L = window.I18N, C = window.MANDI_CONFIG, t = L.t, esc = U.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var M = { crops: [], districts: [], markets: [], sources: {} }, db = null, chart = null;
  var rerender = {}; // view -> function to redraw last result after language change

  function detail(e) { return e && (e.code || e.message) ? " [" + (e.code ? e.code + ": " : "") + (e.message || "") + "]" : ""; }
  function msg(el, cls, text) { el.innerHTML = '<p class="notice ' + cls + '">' + esc(text) + "</p>"; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function marketsOf(districtId) { return M.markets.filter(function (m) { return !districtId || m.district_id === districtId; }); }
  function isDemo(r) { var s = M.sources[r.source_id]; return !!(s && /^DEMO/.test(s.name)); }
  function freshBadge(date) {
    var f = U.freshness(date);
    if (f.status === "today") return '<span class="fresh">' + esc(t("fresh_today")) + "</span>";
    return '<span class="fresh' + (f.status === "stale" ? " stale" : "") + '">' +
      esc(t(f.status === "stale" ? "fresh_stale" : "fresh_recent", { d: f.days })) + "</span>";
  }
  function fmtDate(iso) {
    var p = iso.split("-"); return p[2] + "-" + p[1] + "-" + p[0];
  }
  function marketLabel(mid) {
    var m = byId(M.markets, mid); if (!m) return "?";
    var d = byId(M.districts, m.district_id); return L.nameOf(m) + (d ? " (" + L.nameOf(d) + ")" : "");
  }

  function fillSelect(sel, items, allKey, keep) {
    var v = keep !== undefined ? keep : sel.value;
    sel.innerHTML = (allKey ? '<option value="">' + esc(t(allKey)) + "</option>" : "") +
      items.map(function (x) { return '<option value="' + x.id + '">' + esc(L.nameOf(x)) + "</option>"; }).join("");
    if (v && sel.querySelector('option[value="' + v + '"]')) sel.value = v;
  }
  function populate() {
    ["sCrop", "cCrop", "tCrop"].forEach(function (id) { fillSelect($(id), M.crops, "choose_crop"); });
    ["sDistrict", "cDistrict", "tDistrict"].forEach(function (id) { fillSelect($(id), M.districts, "all_districts"); });
    fillSelect($("homeDistrict"), M.districts, null);
    fillSelect($("sMarket"), marketsOf(Number($("sDistrict").value)), "all_markets");
    fillSelect($("tMarket"), marketsOf(Number($("tDistrict").value)), "all_markets");
  }

  async function q(builder) {
    var r = await builder; if (r.error) throw r.error; return r.data || [];
  }

  async function loadMasters() {
    var res = await Promise.all([
      q(db.from("mandi_crops").select("id,name_en,name_kn,name_mr,category").eq("active", true).order("name_en")),
      q(db.from("mandi_districts").select("id,name_en,name_kn,name_mr,state_id").eq("active", true).order("name_en")),
      q(db.from("mandi_markets").select("id,name_en,name_kn,name_mr,district_id").eq("active", true).order("name_en")),
      q(db.from("mandi_sources").select("id,name,url"))
    ]);
    M.crops = res[0]; M.districts = res[1]; M.markets = res[2];
    res[3].forEach(function (s) { M.sources[s.id] = s; });
    populate();
    var def = M.districts.filter(function (d) { return d.name_en === C.DEFAULT_DISTRICT; })[0];
    if (def) $("homeDistrict").value = def.id;
  }

  /* ---------- Home ---------- */
  async function loadHome() {
    var out = $("homeOut"); msg(out, "ok", t("loading"));
    try {
      var latest = await q(db.from("mandi_prices").select("price_date").order("price_date", { ascending: false }).limit(1));
      $("latestUpdate").textContent = latest.length ? fmtDate(latest[0].price_date) : "–";
      var ids = marketsOf(Number($("homeDistrict").value)).map(function (m) { return m.id; });
      if (!ids.length) { msg(out, "warn", t("no_data")); return; }
      var rows = await q(db.from("mandi_prices").select("crop_id,market_id,price_date,variety,min_price,max_price,modal_price,source_id")
        .in("market_id", ids).gte("price_date", U.addDays(U.todayIST(), -C.LOOKBACK_DAYS))
        .order("price_date", { ascending: false }).limit(2000));
      rerender.home = function () { renderHome(rows); }; rerender.home();
    } catch (e) { console.error(e); msg(out, "err", t("err_load") + detail(e)); }
  }
  function renderHome(rows) {
    var out = $("homeOut"), perCrop = {};
    rows.forEach(function (r) { (perCrop[r.crop_id] = perCrop[r.crop_id] || []).push(r); });
    var tiles = Object.keys(perCrop).map(function (cid) {
      var list = perCrop[cid], top = list[0].price_date;
      var sameDay = list.filter(function (r) { return r.price_date === top; });
      var best = sameDay.reduce(function (a, b) { return Number(b.modal_price) > Number(a.modal_price) ? b : a; });
      var mk = {}; sameDay.forEach(function (r) { mk[r.market_id] = 1; });
      return { r: best, n: Object.keys(mk).length, crop: byId(M.crops, Number(cid)) };
    }).filter(function (x) { return x.crop; });
    if (!tiles.length) { msg(out, "warn", t("no_data")); return; }
    var allToday = tiles.every(function (x) { return U.freshness(x.r.price_date).status === "today"; });
    out.innerHTML = (allToday ? "" : '<p class="notice warn">' + esc(t("not_updated_today")) + "</p>") +
      '<div class="board">' + tiles.map(function (x) { return tile(x.r, x.crop, x.n); }).join("") + "</div>";
  }
  function tile(r, crop, n) {
    return '<article class="tile"><div class="crop">' + esc(L.nameOf(crop)) + (isDemo(r) ? '<span class="demo">' + esc(t("demo_badge")) + "</span>" : "") +
      '</div><div class="mkt">' + esc(marketLabel(r.market_id)) + (n > 1 ? " · " + esc(t("markets_count", { n: n })) : "") + " · " + esc(r.variety) +
      '</div><div class="modal">' + U.formatINR(r.modal_price) + '</div><div class="unit">' + esc(t("modal_price")) + " / " + esc(t("per_quintal")) +
      '</div><div class="range"><span>' + esc(t("min_price")) + " " + U.formatINR(r.min_price) + "</span><span>" + esc(t("max_price")) + " " + U.formatINR(r.max_price) +
      "</span></div>" + freshBadge(r.price_date) + " <small>" + fmtDate(r.price_date) + "</small></article>";
  }

  /* ---------- Search ---------- */
  async function doSearch(e) {
    e.preventDefault();
    var out = $("searchOut"), crop = Number($("sCrop").value), dist = Number($("sDistrict").value),
      mkt = Number($("sMarket").value), date = $("sDate").value;
    msg(out, "ok", t("loading"));
    try {
      var qb = db.from("mandi_prices").select("crop_id,market_id,price_date,variety,min_price,max_price,modal_price,unit,source_id");
      if (crop) qb = qb.eq("crop_id", crop);
      if (mkt) qb = qb.eq("market_id", mkt);
      else if (dist) qb = qb.in("market_id", marketsOf(dist).map(function (m) { return m.id; }).concat([-1]));
      qb = date ? qb.eq("price_date", date) : qb.gte("price_date", U.addDays(U.todayIST(), -C.LOOKBACK_DAYS));
      var rows = await q(qb.order("price_date", { ascending: false }).limit(2000));
      if (!date) rows = U.latestPerMarket(rows);
      rerender.search = function () { renderTable(out, rows, null); }; rerender.search();
    } catch (err) { console.error(err); msg(out, "err", t("err_load") + detail(err)); }
  }

  function renderTable(out, rows, stats) {
    if (!rows.length) { msg(out, "warn", t("no_data")); return; }
    var anyOld = rows.some(function (r) { return U.freshness(r.price_date).status !== "today"; });
    var head = "<tr><th>" + esc(t("lbl_crop")) + "</th><th>" + esc(t("lbl_market")) + "</th><th>" + esc(t("lbl_variety")) +
      '</th><th class="num">' + esc(t("min_price")) + '</th><th class="num">' + esc(t("max_price")) + '</th><th class="num">' + esc(t("modal_price")) +
      "</th><th>" + esc(t("reported_on")) + "</th><th>" + esc(t("source")) + "</th></tr>";
    var body = rows.map(function (r) {
      var cls = "", pill = "";
      if (stats && rows.length > 1 && r === stats.highest) { cls = "hi"; pill = ' <span class="pill hi">' + esc(t("highest")) + "</span>"; }
      else if (stats && rows.length > 1 && r === stats.lowest) { cls = "lo"; pill = ' <span class="pill lo">' + esc(t("lowest")) + "</span>"; }
      var s = M.sources[r.source_id];
      return '<tr class="' + cls + '"><td>' + esc(L.nameOf(byId(M.crops, r.crop_id))) + "</td><td>" + esc(marketLabel(r.market_id)) + pill +
        "</td><td>" + esc(r.variety) + '</td><td class="num">' + U.formatINR(r.min_price) + '</td><td class="num">' + U.formatINR(r.max_price) +
        '</td><td class="num"><b>' + U.formatINR(r.modal_price) + "</b></td><td>" + fmtDate(r.price_date) + "<br>" + freshBadge(r.price_date) +
        "</td><td>" + (s ? esc(s.name) : "–") + (isDemo(r) ? '<span class="demo">' + esc(t("demo_badge")) + "</span>" : "") + "</td></tr>";
    }).join("");
    out.innerHTML = (anyOld ? '<p class="notice warn">' + esc(t("not_updated_today")) + "</p>" : "") +
      '<div class="tablewrap"><table><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" +
      '<p class="hint">' + esc(t("per_quintal")) + ". " + esc(t("disclaimer")) + "</p>";
  }

  /* ---------- Compare ---------- */
  async function doCompare(e) {
    e.preventDefault();
    var out = $("compareOut"), crop = Number($("cCrop").value), dist = Number($("cDistrict").value);
    if (!crop) { msg(out, "warn", t("choose_crop")); return; }
    msg(out, "ok", t("loading"));
    try {
      var ids = marketsOf(dist).map(function (m) { return m.id; }).concat([-1]);
      var rows = await q(db.from("mandi_prices").select("crop_id,market_id,price_date,variety,min_price,max_price,modal_price,unit,source_id")
        .eq("crop_id", crop).in("market_id", ids).gte("price_date", U.addDays(U.todayIST(), -C.LOOKBACK_DAYS))
        .order("price_date", { ascending: false }).limit(2000));
      rows = U.latestPerMarket(rows);
      rerender.compare = function () {
        var st = U.compareStats(rows);
        if (!st) { msg(out, "warn", t("no_data")); return; }
        var box = document.createElement("div"); renderTable(box, rows, st);
        out.innerHTML = (st.mixedDates ? '<p class="notice warn">' + esc(t("mixed_dates_warn")) + "</p>" : "") +
          '<div class="stats"><div class="stat"><b>' + U.formatINR(st.highest.modal_price) + "</b><span>" + esc(t("highest")) + ": " + esc(marketLabel(st.highest.market_id)) +
          '</span></div><div class="stat"><b>' + U.formatINR(st.lowest.modal_price) + "</b><span>" + esc(t("lowest")) + ": " + esc(marketLabel(st.lowest.market_id)) +
          '</span></div><div class="stat"><b>' + U.formatINR(st.spread) + "</b><span>" + esc(t("spread")) + "</span></div></div>" + box.innerHTML;
      };
      rerender.compare();
    } catch (err) { console.error(err); msg(out, "err", t("err_load") + detail(err)); }
  }

  /* ---------- Trend ---------- */
  async function doTrend(e) {
    e.preventDefault();
    var out = $("trendOut"), crop = Number($("tCrop").value), mkt = Number($("tMarket").value);
    if (!crop || !mkt) { msg(out, "warn", t("need_market")); return; }
    msg(out, "ok", t("loading"));
    try {
      var rows = await q(db.from("mandi_prices").select("price_date,variety,min_price,max_price,modal_price,source_id")
        .eq("crop_id", crop).eq("market_id", mkt).gte("price_date", U.addDays(U.todayIST(), -90))
        .order("price_date", { ascending: false }).limit(300));
      var pts = U.lastNDates(rows, 7);
      rerender.trend = function () { renderTrend(out, pts, rows.some(isDemo)); }; rerender.trend();
    } catch (err) { console.error(err); msg(out, "err", t("err_load") + detail(err)); }
  }
  function renderTrend(out, pts, demo) {
    if (chart) { chart.destroy(); chart = null; }
    if (!pts.length) { msg(out, "warn", t("no_data")); return; }
    var dir = U.trendDirection(pts);
    var html = (demo ? '<p class="notice err">' + esc(t("demo_badge")) + "</p>" : "") +
      (pts.length < 7 ? '<p class="notice warn">' + esc(t("trend_few", { n: pts.length })) + "</p>" : "") +
      '<p class="trendtag ' + dir + '">' + esc(t("trend_" + dir)) + "</p>" +
      '<div class="chartbox"><canvas id="trendChart" aria-label="' + esc(t("trend_title")) + '" role="img"></canvas></div>' +
      '<div class="tablewrap"><table><thead><tr><th>' + esc(t("lbl_date")) + '</th><th class="num">' + esc(t("min_price")) + '</th><th class="num">' +
      esc(t("max_price")) + '</th><th class="num">' + esc(t("modal_price")) + "</th></tr></thead><tbody>" +
      pts.map(function (p) { return "<tr><td>" + fmtDate(p.date) + '</td><td class="num">' + U.formatINR(p.min) + '</td><td class="num">' + U.formatINR(p.max) +
        '</td><td class="num"><b>' + U.formatINR(p.modal) + "</b></td></tr>"; }).join("") + "</tbody></table></div>";
    out.innerHTML = html;
    if (!window.Chart) return; // table above is the fallback
    var css = getComputedStyle(document.documentElement), col = function (v) { return css.getPropertyValue(v).trim(); };
    chart = new window.Chart($("trendChart"), {
      type: "line",
      data: { labels: pts.map(function (p) { return fmtDate(p.date).slice(0, 5); }), datasets: [
        { label: t("modal_price"), data: pts.map(function (p) { return p.modal; }), borderColor: col("--field"), backgroundColor: col("--field"), borderWidth: 3, tension: .25 },
        { label: t("max_price"), data: pts.map(function (p) { return p.max; }), borderColor: col("--mustard"), borderDash: [6, 4], pointRadius: 0, borderWidth: 2 },
        { label: t("min_price"), data: pts.map(function (p) { return p.min; }), borderColor: col("--brick"), borderDash: [6, 4], pointRadius: 0, borderWidth: 2 }
      ] },
      options: { responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { labels: { color: col("--ink") } }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ": " + U.formatINR(c.parsed.y); } } } },
        scales: { x: { ticks: { color: col("--muted") }, grid: { color: col("--line") } },
                  y: { ticks: { color: col("--muted"), callback: function (v) { return "₹" + v; } }, grid: { color: col("--line") } } } }
    });
  }

  /* ---------- wiring ---------- */
  function showView(v) {
    document.querySelectorAll("nav.tabs button").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-view") === v); });
    document.querySelectorAll("section.view").forEach(function (s) { s.classList.toggle("active", s.id === "view-" + v); });
  }
  function wire() {
    document.querySelectorAll("[data-lang]").forEach(function (b) {
      b.addEventListener("click", function () {
        L.setLang(b.getAttribute("data-lang")); populate();
        Object.keys(rerender).forEach(function (k) { rerender[k](); });
      });
    });
    document.querySelectorAll("nav.tabs button").forEach(function (b) { b.addEventListener("click", function () { showView(b.getAttribute("data-view")); }); });
    $("sDistrict").addEventListener("change", function () { fillSelect($("sMarket"), marketsOf(Number(this.value)), "all_markets", ""); });
    $("tDistrict").addEventListener("change", function () { fillSelect($("tMarket"), marketsOf(Number(this.value)), "all_markets", ""); });
    $("homeDistrict").addEventListener("change", loadHome);
    $("homeForm").addEventListener("submit", function (e) { e.preventDefault(); });
    $("searchForm").addEventListener("submit", doSearch);
    $("compareForm").addEventListener("submit", doCompare);
    $("trendForm").addEventListener("submit", doTrend);
    $("sDate").max = U.todayIST();
  }

  async function init() {
    L.apply(); wire();
    if (!window.supabase || !window.supabase.createClient) { msg($("globalMsg"), "err", t("err_load") + " (Supabase library)"); return; }
    db = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: false } });
    try { await loadMasters(); await loadHome(); }
    catch (e) { console.error(e); msg($("globalMsg"), "err", t("err_load") + detail(e) + (e && (e.code === "42P01" || e.code === "PGRST205") ? " – run schema.sql in Supabase first." : "")); }
  }
  document.addEventListener("DOMContentLoaded", init);
})();
