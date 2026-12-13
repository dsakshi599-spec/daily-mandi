/* Admin area. The browser is NOT the security boundary – RLS in schema.sql is.
   UI hiding (super-only tabs, area-limited markets) is convenience; the database enforces it. */
(function () {
  "use strict";
  var U = window.MandiUtils, C = window.MANDI_CONFIG, t = window.I18N.t, esc = U.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var db = null, me = null, M = { crops: [], districts: [], states: [], markets: [], sources: [], admins: [] }, editingPriceId = null;

  function flash(cls, text) {
    $("flash").innerHTML = text ? '<p class="notice ' + cls + '">' + esc(text) + "</p>" : "";
    if (text) window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function dbErr(e) { console.error(e); flash("err", t(U.friendlyDbError(e)) + (e && e.message ? " [" + e.message + "]" : "")); }
  async function q(b) { var r = await b; if (r.error) throw r.error; return r.data || []; }
  function must(rows) { if (!rows.length) throw { code: "42501", message: "No row was changed (blocked by area rule or record missing)" }; return rows; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i]; return null; }
  function opts(list, label, sel, blank) {
    return (blank ? '<option value="">' + esc(blank) + "</option>" : "") + list.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (String(sel) === String(x.id) ? " selected" : "") + ">" + esc(label(x)) + "</option>";
    }).join("");
  }
  function mName(m) { var d = byId(M.districts, m.district_id); return m.name_en + (d ? " – " + d.name_en : "") + (m.active === false ? " (inactive)" : ""); }
  function isSuper() { return me && me.role === "super"; }
  function myMarkets() { return M.markets.filter(function (m) { return isSuper() || m.district_id === me.district_id; }); }
  function fmt(d) { return d ? d.split("-").reverse().join("-") : ""; }

  /* ---------------- auth ---------------- */
  async function login(e) {
    e.preventDefault(); $("loginBtn").disabled = true; flash();
    var r = await db.auth.signInWithPassword({ email: $("lEmail").value.trim(), password: $("lPass").value });
    $("loginBtn").disabled = false; $("lPass").value = "";
    if (r.error) { flash("err", "Login failed: " + r.error.message); return; }
    await afterLogin(r.data.user);
  }
  async function afterLogin(user) {
    try {
      var rows = await q(db.from("mandi_admins").select("*").eq("user_id", user.id).limit(1));
      if (!rows.length || !rows[0].active) {
        await db.auth.signOut();
        flash("err", "This account is not an active admin. Ask the super admin to add you in mandi_admins.");
        return;
      }
      me = rows[0];
      await loadMasters();
      var area = isSuper() ? "Super admin – all areas" : "District admin – " + ((byId(M.districts, me.district_id) || {}).name_en || "?");
      $("who").textContent = me.full_name + " · " + area;
      $("loginBox").classList.add("hidden"); $("adminArea").classList.remove("hidden");
      $("logoutBtn").classList.remove("hidden"); $("adminTabs").classList.remove("hidden");
      buildTabs(); show("dashboard");
    } catch (e) {
      dbErr(e);
      if (e && (e.code === "42P01" || e.code === "PGRST205")) flash("err", "Tables missing. Run schema.sql in the Supabase SQL editor first.");
    }
  }
  async function logout() { await db.auth.signOut(); location.reload(); }

  async function loadMasters() {
    var r = await Promise.all([
      q(db.from("mandi_crops").select("*").order("name_en")),
      q(db.from("mandi_districts").select("*").order("name_en")),
      q(db.from("mandi_states").select("*").order("name_en")),
      q(db.from("mandi_markets").select("*").order("name_en")),
      q(db.from("mandi_sources").select("*").order("name")),
      isSuper() ? q(db.from("mandi_admins").select("*").order("full_name")) : Promise.resolve([me])
    ]);
    M.crops = r[0]; M.districts = r[1]; M.states = r[2]; M.markets = r[3]; M.sources = r[4]; M.admins = r[5];
  }

  /* ---------------- tabs ---------------- */
  var TABS = [
    ["dashboard", "Dashboard", false], ["entry", "Daily price entry", false], ["history", "Price history", false],
    ["crops", "Crops", true], ["markets", "Markets", true], ["districts", "Districts", true], ["admins", "Admins", true], ["audit", "Audit log", false]
  ];
  function buildTabs() {
    $("adminTabs").innerHTML = TABS.filter(function (x) { return !x[2] || isSuper(); })
      .map(function (x) { return '<button type="button" data-tab="' + x[0] + '">' + x[1] + "</button>"; }).join("");
    $("adminTabs").querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { flash(); show(b.getAttribute("data-tab")); }); });
  }
  function show(tab) {
    $("adminTabs").querySelectorAll("button").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === tab); });
    ({ dashboard: dashboard, entry: entry, history: history, crops: crops, markets: markets, districts: districts, admins: admins, audit: audit })[tab]();
  }

  /* ---------------- dashboard ---------------- */
  async function dashboard() {
    var A = $("adminArea"); A.innerHTML = "<p>Loading…</p>";
    try {
      var mk = myMarkets().filter(function (m) { return m.active; }), ids = mk.map(function (m) { return m.id; }).concat([-1]), today = U.todayIST();
      var total = await db.from("mandi_prices").select("id", { count: "exact", head: true }).in("market_id", ids);
      if (total.error) throw total.error;
      var todays = await q(db.from("mandi_prices").select("market_id").eq("price_date", today).in("market_id", ids));
      var done = {}; todays.forEach(function (r) { done[r.market_id] = 1; });
      var pending = mk.filter(function (m) { return !done[m.id]; });
      A.innerHTML = '<h2>Dashboard</h2><p class="hint">Today (IST): ' + fmt(today) + '</p><div class="stats">' +
        stat(M.crops.filter(function (c) { return c.active; }).length, "Active crops") + stat(mk.length, "Markets in your area") +
        stat(total.count || 0, "Price records in your area") + stat(Object.keys(done).length, "Markets updated today") + "</div>" +
        (pending.length ? '<div class="notice warn">Not updated today: ' + esc(pending.map(function (m) { return m.name_en; }).join(", ")) +
          ". Farmers will see these as old prices.</div>" : '<div class="notice ok">All markets in your area have at least one price for today.</div>') +
        '<div class="card"><h3>Daily routine</h3><p class="prose">1. Open AGMARKNET or the APMC notice board. 2. Enter each crop’s min, max and modal price for today with the correct source. ' +
        "3. Never copy yesterday’s price as today’s – if no auction happened, enter nothing. The farmer site will show the last real date.</p></div>";
    } catch (e) { dbErr(e); }
  }
  function stat(n, label) { return '<div class="stat"><b>' + esc(n) + "</b><span>" + esc(label) + "</span></div>"; }

  /* ---------------- price entry ---------------- */
  function entry(rec) {
    rec = rec || {}; editingPriceId = rec.id || null;
    var today = U.todayIST(), A = $("adminArea");
    A.innerHTML = '<h2>' + (editingPriceId ? "Edit price #" + esc(editingPriceId) : "Daily price entry") + "</h2>" +
      '<form class="card" id="priceForm" novalidate><div class="grid2">' +
      '<label>Date<input type="date" id="pDate" max="' + today + '" value="' + esc(rec.price_date || today) + '" required></label>' +
      '<label>Crop<select id="pCrop" required>' + opts(M.crops.filter(function (c) { return c.active || c.id === rec.crop_id; }), function (c) { return c.name_en + " / " + c.name_kn + " / " + c.name_mr; }, rec.crop_id, "Choose crop") + "</select></label>" +
      '<label>Market<select id="pMarket" required>' + opts(myMarkets().filter(function (m) { return m.active || m.id === rec.market_id; }), mName, rec.market_id, "Choose market") + "</select></label>" +
      '<label>Variety<input id="pVariety" maxlength="60" value="' + esc(rec.variety || "Local") + '" required></label>' +
      '<label>Minimum price (₹/quintal)<input type="number" inputmode="decimal" min="0" step="0.01" id="pMin" value="' + esc(rec.min_price == null ? "" : rec.min_price) + '" required></label>' +
      '<label>Maximum price (₹/quintal)<input type="number" inputmode="decimal" min="0" step="0.01" id="pMax" value="' + esc(rec.max_price == null ? "" : rec.max_price) + '" required></label>' +
      '<label>Modal price (₹/quintal)<input type="number" inputmode="decimal" min="0" step="0.01" id="pModal" value="' + esc(rec.modal_price == null ? "" : rec.modal_price) + '" required></label>' +
      '<label>Source<select id="pSource" required>' + opts(M.sources, function (s) { return s.name; }, rec.source_id || (M.sources[0] || {}).id) + "</select></label>" +
      '</div><p class="hint">Unit is fixed to quintal (100 kg) so prices stay comparable across markets.</p>' +
      '<div class="rowactions"><button class="btn" type="submit" id="pSave">' + (editingPriceId ? "Save changes" : "Save price") + "</button>" +
      (editingPriceId ? '<button class="btn alt" type="button" id="pCancel">Cancel edit</button>' : "") + "</div></form>" +
      '<h3>Entries for <span id="pDayLabel"></span></h3><div id="dayList"></div>';
    $("priceForm").addEventListener("submit", savePrice);
    if ($("pCancel")) $("pCancel").addEventListener("click", function () { entry(); });
    $("pDate").addEventListener("change", dayList);
    dayList();
  }
  async function savePrice(e) {
    e.preventDefault(); flash();
    var p = { price_date: $("pDate").value, crop_id: Number($("pCrop").value) || null, market_id: Number($("pMarket").value) || null,
      variety: $("pVariety").value.trim(), min_price: $("pMin").value, max_price: $("pMax").value, modal_price: $("pModal").value,
      source_id: Number($("pSource").value) || null, unit: "Quintal" };
    var errs = U.validatePrice(p);
    if (errs.length) { flash("err", errs.map(function (k) { return t(k); }).join(" ")); return; }
    p.min_price = Number(p.min_price); p.max_price = Number(p.max_price); p.modal_price = Number(p.modal_price);
    $("pSave").disabled = true;
    try {
      if (editingPriceId) must(await q(db.from("mandi_prices").update(p).eq("id", editingPriceId).select("id")));
      else must(await q(db.from("mandi_prices").insert(p).select("id")));
      var keepDate = p.price_date, keepMarket = p.market_id, wasEdit = !!editingPriceId;
      entry(); $("pDate").value = keepDate; if (!wasEdit) $("pMarket").value = keepMarket; dayList();
      flash("ok", wasEdit ? "Price updated." : "Price saved.");
    } catch (err) { dbErr(err); if ($("pSave")) $("pSave").disabled = false; }
  }
  async function dayList() {
    var d = $("pDate").value; $("pDayLabel").textContent = fmt(d);
    try {
      var ids = myMarkets().map(function (m) { return m.id; }).concat([-1]);
      var rows = await q(db.from("mandi_prices").select("*").eq("price_date", d).in("market_id", ids).order("market_id").limit(1000));
      $("dayList").innerHTML = priceTable(rows, true);
      bindRowActions($("dayList"), rows);
    } catch (e) { dbErr(e); }
  }
  function priceTable(rows, actions) {
    if (!rows.length) return '<p class="notice warn">No records.</p>';
    return '<div class="tablewrap"><table><thead><tr><th>Date</th><th>Crop</th><th>Market</th><th>Variety</th><th class="num">Min</th><th class="num">Max</th><th class="num">Modal</th><th>Source</th>' +
      (actions ? "<th>Actions</th>" : "") + "</tr></thead><tbody>" + rows.map(function (r) {
        var c = byId(M.crops, r.crop_id) || {}, m = byId(M.markets, r.market_id) || {}, s = byId(M.sources, r.source_id) || {};
        return "<tr><td>" + fmt(r.price_date) + "</td><td>" + esc(c.name_en) + "</td><td>" + esc(m.name_en) + "</td><td>" + esc(r.variety) +
          '</td><td class="num">' + U.formatINR(r.min_price) + '</td><td class="num">' + U.formatINR(r.max_price) + '</td><td class="num"><b>' + U.formatINR(r.modal_price) +
          "</b></td><td>" + esc(s.name || "–") + "</td>" + (actions ? '<td class="rowactions"><button class="btn alt small" data-edit="' + r.id +
          '" type="button">Edit</button><button class="btn danger small" data-del="' + r.id + '" type="button">Delete</button></td>' : "") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }
  function bindRowActions(root, rows) {
    root.querySelectorAll("[data-edit]").forEach(function (b) {
      b.addEventListener("click", function () { show("entry"); entry(byId(rows, b.getAttribute("data-edit"))); });
    });
    root.querySelectorAll("[data-del]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!window.confirm("Delete this price record? It stays in the audit log.")) return;
        try { must(await q(db.from("mandi_prices").delete().eq("id", b.getAttribute("data-del")).select("id"))); flash("ok", "Deleted."); b.closest("tr").remove(); }
        catch (e) { dbErr(e); }
      });
    });
  }

  /* ---------------- history ---------------- */
  function history() {
    var today = U.todayIST();
    $("adminArea").innerHTML = '<h2>Price history</h2><form class="filters" id="hForm">' +
      '<label>Crop<select id="hCrop">' + opts(M.crops, function (c) { return c.name_en; }, "", "All crops") + "</select></label>" +
      '<label>Market<select id="hMarket">' + opts(myMarkets(), mName, "", "All my markets") + "</select></label>" +
      '<label>From<input type="date" id="hFrom" value="' + U.addDays(today, -7) + '"></label>' +
      '<label>To<input type="date" id="hTo" value="' + today + '"></label>' +
      '<button class="btn" type="submit">Show</button></form><div id="hOut"></div>';
    $("hForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var b = db.from("mandi_prices").select("*").gte("price_date", $("hFrom").value || "2000-01-01").lte("price_date", $("hTo").value || today);
        if ($("hCrop").value) b = b.eq("crop_id", $("hCrop").value);
        b = $("hMarket").value ? b.eq("market_id", $("hMarket").value) : b.in("market_id", myMarkets().map(function (m) { return m.id; }).concat([-1]));
        var rows = await q(b.order("price_date", { ascending: false }).limit(1000));
        $("hOut").innerHTML = (rows.length === 1000 ? '<p class="notice warn">Showing first 1000 rows – narrow the filter.</p>' : "") + priceTable(rows, true);
        bindRowActions($("hOut"), rows);
      } catch (err) { dbErr(err); }
    });
    $("hForm").requestSubmit();
  }

  /* ---------------- generic master CRUD (super only) ---------------- */
  function master(cfg) {
    var A = $("adminArea"), list = M[cfg.key], edit = null;
    function draw() {
      A.innerHTML = "<h2>" + esc(cfg.title) + '</h2><form class="card" id="mForm"><h3 id="mHead">Add new</h3><div class="grid2">' +
        cfg.fields.map(function (f) {
          if (f.type === "bool") return '<label>' + esc(f.label) + '<select id="f_' + f.name + '"><option value="true">Yes</option><option value="false">No</option></select></label>';
          if (f.type === "select") return '<label>' + esc(f.label) + '<select id="f_' + f.name + '"' + (f.required ? " required" : "") + ">" + f.options() + "</select></label>";
          return '<label>' + esc(f.label) + '<input id="f_' + f.name + '"' + (f.required ? " required" : "") + (f.pattern ? ' pattern="' + f.pattern + '"' : "") + ' maxlength="120"></label>';
        }).join("") + '</div><div class="rowactions" style="margin-top:12px"><button class="btn" type="submit">Save</button><button class="btn alt" type="button" id="mReset">Clear</button></div></form>' +
        '<div class="tablewrap"><table><thead><tr>' + cfg.cols.map(function (c) { return "<th>" + esc(c[1]) + "</th>"; }).join("") + "<th></th></tr></thead><tbody>" +
        list.map(function (r) { return "<tr>" + cfg.cols.map(function (c) { return "<td>" + esc(c[2] ? c[2](r) : r[c[0]]) + "</td>"; }).join("") +
          '<td><button class="btn alt small" type="button" data-medit="' + esc(r[cfg.pk || "id"]) + '">Edit</button></td></tr>'; }).join("") + "</tbody></table></div>";
      $("mForm").addEventListener("submit", save);
      $("mReset").addEventListener("click", function () { edit = null; draw(); });
      A.querySelectorAll("[data-medit]").forEach(function (b) { b.addEventListener("click", function () {
        edit = list.filter(function (r) { return String(r[cfg.pk || "id"]) === b.getAttribute("data-medit"); })[0];
        $("mHead").textContent = "Edit";
        cfg.fields.forEach(function (f) { var el = $("f_" + f.name); el.value = edit[f.name] == null ? "" : String(edit[f.name]); if (f.lockOnEdit) el.disabled = true; });
        $("mForm").scrollIntoView({ behavior: "smooth" });
      }); });
    }
    async function save(e) {
      e.preventDefault(); flash();
      var row = {};
      cfg.fields.forEach(function (f) {
        var v = $("f_" + f.name).value.trim();
        row[f.name] = f.type === "bool" ? v === "true" : f.num ? (v ? Number(v) : null) : (v || null);
      });
      var bad = cfg.fields.filter(function (f) { return f.required && (row[f.name] === null || row[f.name] === ""); });
      if (bad.length) { flash("err", "Required: " + bad.map(function (f) { return f.label; }).join(", ")); return; }
      if (cfg.validate) { var m = cfg.validate(row); if (m) { flash("err", m); return; } }
      try {
        var pk = cfg.pk || "id";
        if (edit) { cfg.fields.forEach(function (f) { if (f.lockOnEdit) delete row[f.name]; }); must(await q(db.from(cfg.table).update(row).eq(pk, edit[pk]).select(pk))); }
        else must(await q(db.from(cfg.table).insert(row).select(pk)));
        await loadMasters(); list = M[cfg.key]; edit = null; draw(); flash("ok", "Saved.");
      } catch (err) { dbErr(err); }
    }
    draw();
  }
  var activeCol = ["active", "Active", function (r) { return r.active ? "Yes" : "No"; }];
  function crops() {
    master({ key: "crops", table: "mandi_crops", title: "Crop master", fields: [
      { name: "name_en", label: "Name (English)", required: true }, { name: "name_kn", label: "Name (ಕನ್ನಡ)", required: true },
      { name: "name_mr", label: "Name (मराठी)", required: true },
      { name: "category", label: "Category", type: "select", required: true, options: function () {
        return ["Vegetable", "Fruit", "Cereal", "Pulse", "Oilseed", "Fibre", "Spice", "Cash crop"].map(function (c) { return '<option value="' + c + '">' + c + "</option>"; }).join(""); } },
      { name: "active", label: "Active", type: "bool" }],
      cols: [["name_en", "English"], ["name_kn", "ಕನ್ನಡ"], ["name_mr", "मराठी"], ["category", "Category"], activeCol] });
  }
  function districts() {
    master({ key: "districts", table: "mandi_districts", title: "District master", fields: [
      { name: "state_id", label: "State", type: "select", num: true, required: true, options: function () { return opts(M.states, function (s) { return s.name_en; }, ""); } },
      { name: "name_en", label: "Name (English)", required: true }, { name: "name_kn", label: "Name (ಕನ್ನಡ)" }, { name: "name_mr", label: "Name (मराठी)" },
      { name: "active", label: "Active", type: "bool" }],
      cols: [["name_en", "District"], ["state_id", "State", function (r) { return (byId(M.states, r.state_id) || {}).name_en; }], ["name_kn", "ಕನ್ನಡ"], ["name_mr", "मराठी"], activeCol] });
  }
  function markets() {
    master({ key: "markets", table: "mandi_markets", title: "APMC market master", fields: [
      { name: "district_id", label: "District", type: "select", num: true, required: true, options: function () { return opts(M.districts, function (d) { return d.name_en; }, ""); } },
      { name: "name_en", label: "Market name (English)", required: true }, { name: "name_kn", label: "Name (ಕನ್ನಡ)" }, { name: "name_mr", label: "Name (मराठी)" },
      { name: "address", label: "Address" }, { name: "pincode", label: "PIN code", pattern: "[1-9][0-9]{5}" }, { name: "active", label: "Active", type: "bool" }],
      validate: function (r) { return r.pincode && !/^[1-9][0-9]{5}$/.test(r.pincode) ? "PIN code must be 6 digits and not start with 0." : ""; },
      cols: [["name_en", "Market"], ["district_id", "District", function (r) { return (byId(M.districts, r.district_id) || {}).name_en; }], ["pincode", "PIN"], activeCol] });
  }
  function admins() {
    master({ key: "admins", table: "mandi_admins", pk: "user_id", title: "Admins", fields: [
      { name: "user_id", label: "Auth user UUID (Supabase → Authentication → Users)", required: true, lockOnEdit: true },
      { name: "full_name", label: "Full name", required: true }, { name: "email", label: "Email", required: true },
      { name: "role", label: "Role", type: "select", required: true, options: function () { return '<option value="district">District admin</option><option value="super">Super admin</option>'; } },
      { name: "district_id", label: "District (required for district admin)", type: "select", num: true, options: function () { return opts(M.districts, function (d) { return d.name_en; }, "", "— none —"); } },
      { name: "active", label: "Active", type: "bool" }],
      validate: function (r) {
        if (r.user_id && !/^[0-9a-f-]{36}$/i.test(r.user_id)) return "User UUID looks wrong. Copy it from Authentication → Users.";
        if (r.role === "district" && !r.district_id) return "District admin needs a district.";
        return "";
      },
      cols: [["full_name", "Name"], ["email", "Email"], ["role", "Role"], ["district_id", "District", function (r) { return (byId(M.districts, r.district_id) || {}).name_en || "All"; }], activeCol] });
    $("adminArea").insertAdjacentHTML("afterbegin", '<p class="notice warn">Create the login first in Supabase → Authentication → Add user (email + strong password), then paste its UUID here. A browser with a public key cannot create logins – that is correct security, not a missing feature.</p>');
  }

  /* ---------------- audit ---------------- */
  async function audit() {
    var A = $("adminArea"); A.innerHTML = "<h2>Audit log</h2><p>Loading…</p>";
    try {
      var rows = await q(db.from("mandi_price_audit").select("*").order("changed_at", { ascending: false }).limit(200));
      A.innerHTML = "<h2>Audit log</h2><p class=\"hint\">Last 200 changes" + (isSuper() ? " (all admins)" : " (yours)") + ".</p>" +
        (rows.length ? '<div class="tablewrap"><table><thead><tr><th>When</th><th>Action</th><th>Admin</th><th>Record</th></tr></thead><tbody>' + rows.map(function (r) {
          var d = r.new_data || r.old_data || {}, a = byId(M.admins.map(function (x) { return { id: x.user_id, n: x.full_name }; }), r.admin_id);
          var c = byId(M.crops, d.crop_id) || {}, m = byId(M.markets, d.market_id) || {};
          var change = r.action === "UPDATE" && r.old_data ? " (modal " + U.formatINR(r.old_data.modal_price) + " → " + U.formatINR(d.modal_price) + ")" : "";
          return "<tr><td>" + esc(new Date(r.changed_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })) + "</td><td>" + esc(r.action) + "</td><td>" +
            esc(a ? a.n : (r.admin_id ? r.admin_id.slice(0, 8) + "…" : "SQL editor")) + "</td><td>" + esc(fmt(d.price_date) + " · " + (c.name_en || "?") + " · " + (m.name_en || "?") + change) + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<p class="notice warn">No changes logged yet.</p>');
    } catch (e) { dbErr(e); }
  }

  /* ---------------- init ---------------- */
  async function init() {
    if (!window.supabase || !window.supabase.createClient) { flash("err", "Supabase library failed to load. Check internet / ad-blocker."); return; }
    db = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    $("loginForm").addEventListener("submit", login);
    $("logoutBtn").addEventListener("click", logout);
    var s = await db.auth.getSession();
    if (s.data && s.data.session) await afterLogin(s.data.session.user);
    db.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT" && me) location.reload(); });
  }
  document.addEventListener("DOMContentLoaded", init);
})();
