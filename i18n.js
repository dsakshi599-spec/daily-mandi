/* Farmer-facing text in English, Kannada, Marathi. Admin area is English-only (documented decision). */
(function (root) {
  "use strict";
  var D = {
    en: {
      brand: "Daily Mandi Price Board", tagline: "Know the market price before you sell.",
      nav_home: "Home", nav_search: "Price search", nav_compare: "Compare markets", nav_trend: "Price trend", nav_about: "About", admin_link: "Admin",
      lbl_crop: "Crop", lbl_district: "District", lbl_market: "Market", lbl_date: "Date", lbl_variety: "Variety",
      all_districts: "All districts", all_markets: "All markets", choose_crop: "Choose crop", any_date: "Latest price",
      btn_search: "Search", btn_compare: "Compare", btn_trend: "Show trend",
      min_price: "Minimum price", max_price: "Maximum price", modal_price: "Modal price", per_quintal: "per quintal",
      reported_on: "Reported on", source: "Source", todays_price: "Today's price", latest_update: "Latest update",
      highlights_title: "Latest prices in your district",
      fresh_today: "Today's price", fresh_recent: "Price from {d} day(s) ago",
      fresh_stale: "Old price – reported {d} days ago. Today's price is not yet updated.",
      no_data: "No price data for this choice. Try another market or date.",
      loading: "Loading…", err_load: "Could not load data. Check your internet and try again.",
      compare_title: "Compare nearby market prices", compare_hint: "Latest price of each market, sorted by modal price.",
      highest: "Highest", lowest: "Lowest", spread: "Difference",
      mixed_dates_warn: "Note: these prices are from different dates. Check the date before comparing.",
      trend_title: "Last 7 days price trend", trend_up: "Price is rising", trend_down: "Price is falling", trend_stable: "Price is stable",
      trend_insufficient: "Not enough data to show a trend", trend_few: "Only {n} day(s) of data available", need_market: "Choose both crop and market",
      about_title: "About this website",
      about_body: "Shows daily crop prices from nearby APMC markets in simple language. Prices are entered by verified admins from official sources (AGMARKNET, APMC notice boards).",
      disclaimer: "The price shown is not a guarantee of what you will get. The actual price depends on quality, variety, quantity, demand and the auction.",
      not_updated_today: "Some prices are not from today. Check the reported date before deciding.", demo_badge: "Demo data – not a real market price", markets_count: "{n} market(s)",
      err_crop: "Choose a crop.", err_market: "Choose a market.", err_date: "Enter a valid date.", err_future: "Price date cannot be in the future.",
      err_number: "All three prices must be numbers.", err_negative: "Prices cannot be negative.", err_min_max: "Minimum price cannot be more than maximum price.",
      err_modal: "Modal price must be between minimum and maximum.", err_too_high: "Price looks unrealistic (above ₹10,00,000/quintal). Check the entry.",
      err_variety: "Enter a variety (use 'Local' if unknown).", err_duplicate: "A price for this crop, market, variety and date already exists. Edit that record instead.",
      err_check: "The database rejected the values (price order rule).", err_fk: "Referenced crop/market no longer exists.",
      err_rls: "You are not allowed to change this record (outside your area or not an admin).", err_network: "Network error. Check your connection.",
      err_unknown: "Something went wrong. See the browser console for details."
    },
    kn: {
      brand: "ದೈನಂದಿನ ಮಂಡಿ ಬೆಲೆ ಫಲಕ", tagline: "ಮಾರುವ ಮೊದಲು ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ತಿಳಿಯಿರಿ.",
      nav_home: "ಮುಖಪುಟ", nav_search: "ಬೆಲೆ ಹುಡುಕಿ", nav_compare: "ಮಾರುಕಟ್ಟೆ ಹೋಲಿಕೆ", nav_trend: "ಬೆಲೆ ಪ್ರವೃತ್ತಿ", nav_about: "ನಮ್ಮ ಬಗ್ಗೆ", admin_link: "ನಿರ್ವಾಹಕ",
      lbl_crop: "ಬೆಳೆ", lbl_district: "ಜಿಲ್ಲೆ", lbl_market: "ಮಾರುಕಟ್ಟೆ", lbl_date: "ದಿನಾಂಕ", lbl_variety: "ತಳಿ",
      all_districts: "ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು", all_markets: "ಎಲ್ಲಾ ಮಾರುಕಟ್ಟೆಗಳು", choose_crop: "ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ", any_date: "ಇತ್ತೀಚಿನ ಬೆಲೆ",
      btn_search: "ಹುಡುಕಿ", btn_compare: "ಹೋಲಿಸಿ", btn_trend: "ಪ್ರವೃತ್ತಿ ನೋಡಿ",
      min_price: "ಕನಿಷ್ಠ ಬೆಲೆ", max_price: "ಗರಿಷ್ಠ ಬೆಲೆ", modal_price: "ಮಾದರಿ ಬೆಲೆ", per_quintal: "ಪ್ರತಿ ಕ್ವಿಂಟಾಲ್",
      reported_on: "ವರದಿ ದಿನಾಂಕ", source: "ಮೂಲ", todays_price: "ಇಂದಿನ ಬೆಲೆ", latest_update: "ಕೊನೆಯ ನವೀಕರಣ",
      highlights_title: "ನಿಮ್ಮ ಜಿಲ್ಲೆಯ ಇತ್ತೀಚಿನ ಬೆಲೆಗಳು",
      fresh_today: "ಇಂದಿನ ಬೆಲೆ", fresh_recent: "{d} ದಿನಗಳ ಹಿಂದಿನ ಬೆಲೆ",
      fresh_stale: "ಹಳೆಯ ಬೆಲೆ – {d} ದಿನಗಳ ಹಿಂದೆ ವರದಿಯಾಗಿದೆ. ಇಂದಿನ ಬೆಲೆ ಇನ್ನೂ ನವೀಕರಿಸಿಲ್ಲ.",
      no_data: "ಈ ಆಯ್ಕೆಗೆ ಬೆಲೆ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಬೇರೆ ಮಾರುಕಟ್ಟೆ ಅಥವಾ ದಿನಾಂಕ ಆಯ್ಕೆಮಾಡಿ.",
      loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…", err_load: "ಮಾಹಿತಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      compare_title: "ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳ ಬೆಲೆ ಹೋಲಿಕೆ", compare_hint: "ಪ್ರತಿ ಮಾರುಕಟ್ಟೆಯ ಇತ್ತೀಚಿನ ಬೆಲೆ, ಮಾದರಿ ಬೆಲೆಯ ಪ್ರಕಾರ ಜೋಡಿಸಲಾಗಿದೆ.",
      highest: "ಅತಿ ಹೆಚ್ಚು", lowest: "ಅತಿ ಕಡಿಮೆ", spread: "ವ್ಯತ್ಯಾಸ",
      mixed_dates_warn: "ಗಮನಿಸಿ: ಈ ಬೆಲೆಗಳು ಬೇರೆ ಬೇರೆ ದಿನಾಂಕಗಳದ್ದು. ಹೋಲಿಸುವ ಮೊದಲು ದಿನಾಂಕ ನೋಡಿ.",
      trend_title: "ಕಳೆದ 7 ದಿನಗಳ ಬೆಲೆ ಪ್ರವೃತ್ತಿ", trend_up: "ಬೆಲೆ ಏರುತ್ತಿದೆ", trend_down: "ಬೆಲೆ ಇಳಿಯುತ್ತಿದೆ", trend_stable: "ಬೆಲೆ ಸ್ಥಿರವಾಗಿದೆ",
      trend_insufficient: "ಪ್ರವೃತ್ತಿ ತೋರಿಸಲು ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ", trend_few: "ಕೇವಲ {n} ದಿನಗಳ ಮಾಹಿತಿ ಲಭ್ಯವಿದೆ", need_market: "ಬೆಳೆ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಎರಡನ್ನೂ ಆಯ್ಕೆಮಾಡಿ",
      about_title: "ಈ ವೆಬ್‌ಸೈಟ್ ಬಗ್ಗೆ",
      about_body: "ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆಗಳ ದೈನಂದಿನ ಬೆಳೆ ಬೆಲೆಗಳನ್ನು ಸರಳ ಭಾಷೆಯಲ್ಲಿ ತೋರಿಸುತ್ತದೆ. ಅಧಿಕೃತ ಮೂಲಗಳಿಂದ (AGMARKNET, ಎಪಿಎಂಸಿ ಸೂಚನಾ ಫಲಕ) ಪರಿಶೀಲಿತ ನಿರ್ವಾಹಕರು ಬೆಲೆಗಳನ್ನು ನಮೂದಿಸುತ್ತಾರೆ.",
      disclaimer: "ತೋರಿಸಿದ ಬೆಲೆ ನಿಮಗೆ ಸಿಗುವ ಬೆಲೆಯ ಖಾತರಿಯಲ್ಲ. ನಿಜವಾದ ಬೆಲೆ ಗುಣಮಟ್ಟ, ತಳಿ, ಪ್ರಮಾಣ, ಬೇಡಿಕೆ ಮತ್ತು ಹರಾಜನ್ನು ಅವಲಂಬಿಸಿರುತ್ತದೆ.",
      not_updated_today: "ಕೆಲವು ಬೆಲೆಗಳು ಇಂದಿನವಲ್ಲ. ನಿರ್ಧರಿಸುವ ಮೊದಲು ವರದಿ ದಿನಾಂಕ ನೋಡಿ.", demo_badge: "ಡೆಮೊ ಮಾಹಿತಿ – ನಿಜವಾದ ಮಾರುಕಟ್ಟೆ ಬೆಲೆಯಲ್ಲ", markets_count: "{n} ಮಾರುಕಟ್ಟೆಗಳು"
    },
    mr: {
      brand: "दैनिक मंडी भाव फलक", tagline: "विकण्याआधी बाजारभाव जाणून घ्या.",
      nav_home: "मुख्यपृष्ठ", nav_search: "भाव शोधा", nav_compare: "बाजार तुलना", nav_trend: "किंमत कल", nav_about: "आमच्याविषयी", admin_link: "प्रशासक",
      lbl_crop: "पीक", lbl_district: "जिल्हा", lbl_market: "बाजार", lbl_date: "दिनांक", lbl_variety: "वाण",
      all_districts: "सर्व जिल्हे", all_markets: "सर्व बाजार", choose_crop: "पीक निवडा", any_date: "नवीनतम भाव",
      btn_search: "शोधा", btn_compare: "तुलना करा", btn_trend: "कल पहा",
      min_price: "किमान किंमत", max_price: "कमाल किंमत", modal_price: "सर्वसाधारण किंमत", per_quintal: "प्रति क्विंटल",
      reported_on: "नोंद दिनांक", source: "स्रोत", todays_price: "आजचा भाव", latest_update: "शेवटचे अद्यतन",
      highlights_title: "तुमच्या जिल्ह्यातील नवीनतम भाव",
      fresh_today: "आजचा भाव", fresh_recent: "{d} दिवसांपूर्वीचा भाव",
      fresh_stale: "जुना भाव – {d} दिवसांपूर्वी नोंदवला. आजचा भाव अजून अद्यतनित झालेला नाही.",
      no_data: "या निवडीसाठी भावाची माहिती उपलब्ध नाही. दुसरा बाजार किंवा दिनांक निवडा.",
      loading: "लोड होत आहे…", err_load: "माहिती लोड झाली नाही. इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.",
      compare_title: "जवळच्या बाजारांतील भावांची तुलना", compare_hint: "प्रत्येक बाजाराचा नवीनतम भाव, सर्वसाधारण किंमतीनुसार क्रमाने.",
      highest: "सर्वाधिक", lowest: "सर्वात कमी", spread: "फरक",
      mixed_dates_warn: "सूचना: हे भाव वेगवेगळ्या दिनांकांचे आहेत. तुलना करण्यापूर्वी दिनांक पहा.",
      trend_title: "मागील ७ दिवसांचा किंमत कल", trend_up: "भाव वाढत आहे", trend_down: "भाव कमी होत आहे", trend_stable: "भाव स्थिर आहे",
      trend_insufficient: "कल दाखवण्यासाठी पुरेशी माहिती नाही", trend_few: "फक्त {n} दिवसांची माहिती उपलब्ध", need_market: "पीक आणि बाजार दोन्ही निवडा",
      about_title: "या संकेतस्थळाविषयी",
      about_body: "जवळच्या एपीएमसी बाजारांतील दैनिक पिकांचे भाव सोप्या भाषेत दाखवते. अधिकृत स्रोतांवरून (AGMARKNET, एपीएमसी सूचना फलक) पडताळलेले प्रशासक भाव नोंदवतात.",
      disclaimer: "दाखवलेला भाव तुम्हाला मिळण्याची हमी नाही. प्रत्यक्ष भाव गुणवत्ता, वाण, प्रमाण, मागणी आणि लिलावावर अवलंबून असतो.",
      not_updated_today: "काही भाव आजचे नाहीत. निर्णय घेण्यापूर्वी नोंद दिनांक पहा.", demo_badge: "डेमो माहिती – खरा बाजारभाव नाही", markets_count: "{n} बाजार"
    }
  };
  var lang = "en";
  try { var s = localStorage.getItem("mandi_lang"); if (D[s]) lang = s; } catch (e) {}
  function t(key, vars) {
    var str = (D[lang] && D[lang][key]) || D.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { str = str.split("{" + k + "}").join(vars[k]); });
    return str;
  }
  function setLang(l) {
    if (!D[l]) return; lang = l;
    try { localStorage.setItem("mandi_lang", l); } catch (e) {}
    apply();
  }
  function apply() {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang === "en" ? "en" : lang + "-IN";
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
  }
  function nameOf(obj) { if (!obj) return ""; return obj["name_" + lang] || obj.name_en || ""; }
  var api = { DICT: D, t: t, setLang: setLang, apply: apply, nameOf: nameOf, getLang: function () { return lang; } };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.I18N = api;
})(this);
