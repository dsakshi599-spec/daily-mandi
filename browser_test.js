/* Real-browser smoke test with an in-memory fake Supabase (no network). Run: node browser_test.js */
const puppeteer = require(process.env.PUPPETEER_PATH || "/opt/npm-tools/node_modules/puppeteer");
const path = require("path"), fs = require("fs");
const EXE = process.env.CHROME_PATH || "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const MOCK = `
(function(){
  var today=new Date(Date.now()+5.5*3600e3).toISOString().slice(0,10);
  function add(n){var d=new Date(today+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
  var DB={
   mandi_crops:[{id:1,name_en:"Onion",name_kn:"ಈರುಳ್ಳಿ",name_mr:"कांदा",category:"Vegetable",active:true},{id:2,name_en:"Tomato",name_kn:"ಟೊಮೆಟೊ",name_mr:"टोमॅटो",category:"Vegetable",active:true}],
   mandi_states:[{id:1,name_en:"Karnataka"}],
   mandi_districts:[{id:1,state_id:1,name_en:"Belagavi",name_kn:"ಬೆಳಗಾವಿ",name_mr:"बेळगाव",active:true},{id:2,state_id:1,name_en:"Dharwad",active:true}],
   mandi_markets:[{id:1,district_id:1,name_en:"Belagavi APMC",name_kn:"ಬೆಳಗಾವಿ ಎಪಿಎಂಸಿ",active:true},{id:2,district_id:1,name_en:"Gokak APMC",active:true},{id:3,district_id:2,name_en:"Hubballi APMC",active:true}],
   mandi_sources:[{id:1,name:"AGMARKNET"},{id:2,name:"DEMO – not real"}],
   mandi_prices:[], mandi_price_audit:[],
   mandi_admins:[{user_id:"11111111-1111-1111-1111-111111111111",full_name:"Test Super",email:"a@b.c",role:"super",district_id:null,active:true}]
  }, pid=1;
  for(var i=0;i<9;i++){[1,2,3].forEach(function(m){DB.mandi_prices.push({id:pid++,crop_id:1,market_id:m,price_date:add(-i),variety:"Local",min_price:1500+i*10,max_price:2500,modal_price:2000+m*100+i*10,unit:"Quintal",source_id:2})})}
  window.__DB=DB; window.__calls=[];
  function QB(table){var f=[],op="select",payload=null,lim=1e9,ord=null,self={};
    ["eq","gte","lte","in"].forEach(function(k){self[k]=function(c,v){f.push([k,c,v]);return self}});
    self.select=function(){return self}; self.order=function(c,o){ord=[c,!(o&&o.ascending===false)];return self}; self.limit=function(n){lim=n;return self};
    self.insert=function(p){op="insert";payload=p;return self}; self.update=function(p){op="update";payload=p;return self}; self.delete=function(){op="delete";return self};
    function match(r){return f.every(function(x){var a=r[x[1]],v=x[2];return x[0]=="eq"?String(a)==String(v):x[0]=="gte"?a>=v:x[0]=="lte"?a<=v:v.indexOf(a)>-1})}
    function run(){var T=DB[table]; window.__calls.push(op+":"+table);
      if(op=="insert"){ if(table=="mandi_prices"){ var p=payload; if(T.some(function(r){return r.crop_id==p.crop_id&&r.market_id==p.market_id&&r.variety.toLowerCase()==p.variety.toLowerCase()&&r.price_date==p.price_date})) return {data:null,error:{code:"23505",message:"duplicate key"}}; payload=Object.assign({id:pid++},p);} T.push(payload); return {data:[payload],error:null}}
      var rows=T.filter(match);
      if(op=="update"){rows.forEach(function(r){Object.assign(r,payload)});return {data:rows,error:null}}
      if(op=="delete"){DB[table]=T.filter(function(r){return rows.indexOf(r)<0});return {data:rows,error:null}}
      if(ord)rows=rows.slice().sort(function(a,b){return (a[ord[0]]>b[ord[0]]?1:-1)*(ord[1]?1:-1)});
      return {data:rows.slice(0,lim),error:null,count:rows.length}}
    self.then=function(ok,bad){return Promise.resolve().then(run).then(ok,bad)}; return self}
  var session=null, listeners=[];
  window.supabase={createClient:function(){return{from:QB,auth:{
    getSession:function(){return Promise.resolve({data:{session:session}})},
    signInWithPassword:function(c){ if(c.password==="correct-horse"){session={user:{id:"11111111-1111-1111-1111-111111111111"}};return Promise.resolve({data:{user:session.user},error:null})} return Promise.resolve({data:null,error:{message:"Invalid login credentials"}})},
    signOut:function(){session=null;return Promise.resolve({})}, onAuthStateChange:function(){} }}}};
})();`;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("PASS", m)) : (fail++, console.log("FAIL", m)); };
(async () => {
  const b = await puppeteer.launch({ executablePath: EXE, headless: true, args: ["--no-sandbox", "--disable-web-security"] });
  async function page(file) {
    const p = await b.newPage(), errors = []; await p.setViewport({ width: 390, height: 800 });
    p.on("pageerror", e => errors.push(e.message)); p.on("console", m => m.type() === "error" && !/Failed to load resource|net::|CSP|Content Security/i.test(m.text()) && errors.push(m.text()));
    await p.setRequestInterception(true);
    p.on("request", r => { const u = r.url();
      if (u.includes("supabase-js")) r.respond({ contentType: "application/javascript", body: MOCK });
      else if (u.includes("chart.js")) r.respond({ contentType: "application/javascript", body: "window.Chart=function(c,cfg){window.__chart=cfg;this.destroy=function(){}}" });
      else if (u.startsWith("file://")) r.continue(); else r.abort(); });
    await p.goto("file://" + path.resolve(file)); await new Promise(r => setTimeout(r, 400)); p._errors = errors; return p;
  }
  const txt = (p, s) => p.$eval(s, e => e.innerText);
  // ---------- farmer ----------
  let p = await page("index.html");
  ok(p._errors.length === 0, "index loads with no JS errors " + p._errors.join("|"));
  ok((await p.$$eval("#homeOut .tile", e => e.length)) === 1, "home shows one tile per crop (onion)");
  ok(/Demo data/.test(await txt(p, "#homeOut")), "demo data badge visible");
  ok(/Today's price/.test(await txt(p, "#homeOut")), "today freshness shown for today's rows");
  await p.click("[data-view=search]"); await p.select("#sCrop", "1"); await p.click("#searchForm button[type=submit]"); await new Promise(r => setTimeout(r, 300));
  ok((await p.$$eval("#searchOut tbody tr", e => e.length)) === 3, "search returns latest row per market (3)");
  await p.select("#sDistrict", "1"); await p.click("#searchForm button[type=submit]"); await new Promise(r => setTimeout(r, 300));
  ok((await p.$$eval("#searchOut tbody tr", e => e.length)) === 2, "district filter limits to 2 markets");
  await p.$eval("#sDate", (e, v) => { e.value = v; }, new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)); await p.click("#searchForm button[type=submit]"); await new Promise(r => setTimeout(r, 300));
  ok(/No price data/.test(await txt(p, "#searchOut")), "no-data message for a date with no records");
  await p.click('[data-view=compare]'); await p.select("#cCrop", "1"); await p.click("#compareForm button[type=submit]"); await new Promise(r => setTimeout(r, 300));
  ok(/Highest/.test(await txt(p, "#compareOut")) && (await p.$$eval("#compareOut .pill", e => e.length)) === 2, "compare shows highest + lowest pills");
  await p.click('[data-view=trend]'); await p.select("#tCrop", "1"); await p.select("#tMarket", "1"); await p.click("#trendForm button[type=submit]"); await new Promise(r => setTimeout(r, 300));
  ok((await p.$$eval("#trendOut tbody tr", e => e.length)) === 7, "trend shows exactly 7 reporting dates");
  ok(await p.evaluate(() => window.__chart && window.__chart.data.datasets[0].data.length === 7), "chart receives 7 points");
  await p.select("#tCrop", "2"); await p.click("#trendForm button[type=submit]"); await new Promise(r => setTimeout(r, 300));
  ok(/No price data/.test(await txt(p, "#trendOut")), "trend for crop without data -> no-data message");
  await p.click('[data-lang=kn]'); await new Promise(r => setTimeout(r, 200));
  ok(/ಮುಖಪುಟ/.test(await txt(p, "nav.tabs")) && /ಬೆಳಗಾವಿ/.test(await p.$eval("#homeDistrict", e => e.innerText)), "Kannada UI + Kannada district names");
  await p.click('[data-lang=mr]'); await new Promise(r => setTimeout(r, 200));
  ok(/मुख्यपृष्ठ/.test(await txt(p, "nav.tabs")) && /कांदा/.test(await p.$eval("#sCrop", e => e.innerText)), "Marathi UI + Marathi crop names");
  ok(await p.evaluate(() => document.documentElement.lang) === "mr-IN", "html lang attribute switched");
  const xs = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok(xs, "no horizontal page scroll at 390px width");
  await p.screenshot({ path: "/tmp/farmer_mobile.png" });
  // ---------- admin ----------
  p = await page("admin.html");
  ok(p._errors.length === 0, "admin loads with no JS errors " + p._errors.join("|"));
  ok(await p.$eval("#adminArea", e => e.classList.contains("hidden")), "admin area hidden before login");
  await p.type("#lEmail", "a@b.c"); await p.type("#lPass", "wrongpassword"); await p.click("#loginBtn"); await new Promise(r => setTimeout(r, 300));
  ok(/Login failed/.test(await txt(p, "#flash")) && await p.$eval("#adminArea", e => e.classList.contains("hidden")), "wrong password rejected, area stays hidden");
  await p.type("#lPass", "correct-horse"); await p.click("#loginBtn"); await new Promise(r => setTimeout(r, 500));
  ok(!(await p.$eval("#adminArea", e => e.classList.contains("hidden"))), "correct login opens admin area");
  ok((await p.$$eval("#adminTabs button", e => e.length)) === 8, "super admin sees all 8 tabs");
  ok(/Markets updated today/.test(await txt(p, "#adminArea")), "dashboard rendered");
  await p.click('[data-tab=entry]');
  const fill = async (d, mkt, mn, mx, mo, crop = "2") => { await p.select("#pCrop", crop); await p.select("#pMarket", String(mkt)); for (const [id, v] of [["#pMin", mn], ["#pMax", mx], ["#pModal", mo]]) { await p.$eval(id, e => e.value = ""); await p.type(id, String(v)); } };
  await fill(0, 1, 1000, 2000, 2500); await p.click("#pSave"); await new Promise(r => setTimeout(r, 300));
  ok(/Modal price must be between/.test(await txt(p, "#flash")), "modal above max blocked client-side");
  await fill(0, 1, -5, 2000, 1000); await p.click("#pSave"); await new Promise(r => setTimeout(r, 300));
  ok(/negative/.test(await txt(p, "#flash")), "negative price blocked");
  await fill(0, 1, 1000, 2000, 1500); await p.click("#pSave"); await new Promise(r => setTimeout(r, 400));
  ok(/Price saved/.test(await txt(p, "#flash")) && /Tomato/.test(await txt(p, "#dayList")), "valid price saved and listed in the day table");
  await fill(0, 1, 1000, 2000, 1500); await p.click("#pSave"); await new Promise(r => setTimeout(r, 300));
  ok(/already exists/.test(await txt(p, "#flash")), "duplicate crop+market+variety+date rejected with friendly message");
  await p.$eval("#pDate", e => { e.value = "2099-01-01"; }); await fill(0, 2, 1000, 2000, 1500); await p.$eval("#pDate", e => { e.value = "2099-01-01"; }); await p.click("#pSave"); await new Promise(r => setTimeout(r, 200));
  ok(/future/.test(await txt(p, "#flash")), "future date blocked");
  await p.click('[data-tab=history]'); await new Promise(r => setTimeout(r, 400));
  ok((await p.$$eval("#hOut tbody tr", e => e.length)) > 5, "history lists records");
  await p.click("#hOut [data-edit]"); await new Promise(r => setTimeout(r, 300));
  ok(/Edit price/.test(await txt(p, "#adminArea h2")), "edit loads record into form");
  await p.click('[data-tab=crops]'); await p.type("#f_name_en", "Maize"); await p.type("#f_name_kn", "ಮೆಕ್ಕೆಜೋಳ"); await p.type("#f_name_mr", "मका"); await p.click("#mForm button[type=submit]"); await new Promise(r => setTimeout(r, 400));
  ok(/Maize/.test(await txt(p, "#adminArea table")), "super admin can add a crop");
  await p.click('[data-tab=audit]'); await new Promise(r => setTimeout(r, 300));
  ok(/Audit log/.test(await txt(p, "#adminArea")), "audit tab renders");
  await p.screenshot({ path: "/tmp/admin.png" });
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error("HARNESS ERROR", e); process.exit(2); });
