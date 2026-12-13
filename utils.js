/* Pure helpers – shared by browser and node tests (tests.js). No DOM, no network. */
(function (root) {
  "use strict";
  function todayIST(d) {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(d || new Date());
    var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
    return o.year + "-" + o.month + "-" + o.day;
  }
  function addDays(iso, n) {
    var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function daysBetween(a, b) { // b - a in days
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  }
  function num(v) { if (v === "" || v === null || v === undefined) return NaN; return Number(v); }

  /* Returns list of error keys (i18n keys). Empty list = valid. */
  function validatePrice(p, today) {
    var e = [], min = num(p.min_price), max = num(p.max_price), modal = num(p.modal_price);
    today = today || todayIST();
    if (!p.crop_id) e.push("err_crop");
    if (!p.market_id) e.push("err_market");
    if (!p.price_date || !/^\d{4}-\d{2}-\d{2}$/.test(p.price_date)) e.push("err_date");
    else if (p.price_date > today) e.push("err_future");
    if ([min, max, modal].some(function (x) { return !isFinite(x); })) { e.push("err_number"); return e; }
    if (min < 0 || max < 0 || modal < 0) e.push("err_negative");
    if (min > max) e.push("err_min_max");
    if (modal < min || modal > max) e.push("err_modal");
    if (max > 1000000) e.push("err_too_high");
    if (!String(p.variety || "").trim()) e.push("err_variety");
    return e;
  }

  /* Keep only the latest record per market + variety. */
  function latestPerMarket(rows) {
    var best = {};
    rows.forEach(function (r) {
      var k = (r.crop_id || "") + "|" + r.market_id + "|" + String(r.variety || "").trim().toLowerCase();
      if (!best[k] || r.price_date > best[k].price_date) best[k] = r;
    });
    return Object.keys(best).map(function (k) { return best[k]; })
      .sort(function (a, b) { return Number(b.modal_price) - Number(a.modal_price); });
  }

  function compareStats(rows) {
    if (!rows.length) return null;
    var hi = rows[0], lo = rows[0], dates = {};
    rows.forEach(function (r) {
      if (Number(r.modal_price) > Number(hi.modal_price)) hi = r;
      if (Number(r.modal_price) < Number(lo.modal_price)) lo = r;
      dates[r.price_date] = true;
    });
    return { highest: hi, lowest: lo, spread: Number(hi.modal_price) - Number(lo.modal_price), mixedDates: Object.keys(dates).length > 1 };
  }

  /* Last n distinct reporting dates (ascending). If several varieties share a date, average modal. */
  function lastNDates(rows, n) {
    n = n || 7; var byDate = {};
    rows.forEach(function (r) { (byDate[r.price_date] = byDate[r.price_date] || []).push(r); });
    return Object.keys(byDate).sort().slice(-n).map(function (d) {
      var g = byDate[d], s = function (f) { return g.reduce(function (a, r) { return a + Number(r[f]); }, 0) / g.length; };
      return { date: d, min: Math.round(s("min_price")), max: Math.round(s("max_price")), modal: Math.round(s("modal_price")), count: g.length };
    });
  }

  function trendDirection(points) {
    if (points.length < 2) return "insufficient";
    var first = points[0].modal, last = points[points.length - 1].modal;
    if (!first) return "stable";
    var pct = (last - first) / first * 100;
    return pct > 3 ? "up" : pct < -3 ? "down" : "stable";
  }

  function freshness(date, today) {
    today = today || todayIST();
    if (!date) return { status: "none", days: null };
    var d = daysBetween(date, today);
    return { status: d <= 0 ? "today" : d <= 3 ? "recent" : "stale", days: d };
  }

  function formatINR(v) {
    var n = Number(v); if (!isFinite(n)) return "–";
    return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }
  function escapeHtml(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function friendlyDbError(err) {
    if (!err) return "err_unknown";
    var c = err.code || "";
    if (c === "23505") return "err_duplicate";
    if (c === "23514") return "err_check";
    if (c === "23503") return "err_fk";
    if (c === "42501" || /row-level security/i.test(err.message || "")) return "err_rls";
    if (c === "P0001") return "err_future";
    if (/fetch|network/i.test(err.message || "")) return "err_network";
    return "err_unknown";
  }

  var api = { todayIST: todayIST, addDays: addDays, daysBetween: daysBetween, validatePrice: validatePrice,
    latestPerMarket: latestPerMarket, compareStats: compareStats, lastNDates: lastNDates, trendDirection: trendDirection,
    freshness: freshness, formatINR: formatINR, escapeHtml: escapeHtml, friendlyDbError: friendlyDbError };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MandiUtils = api;
})(this);
