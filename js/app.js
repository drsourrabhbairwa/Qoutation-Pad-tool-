/* Amitek Quotation Pad — digital version of the printed pads.
   Everything is saved in this browser (localStorage). No login and no server. */
(function () {
  'use strict';

  const KEY_QUOTES = 'amk_qp_quotes_v1';
  const KEY_SET = 'amk_qp_settings_v1';
  const KEY_DRAFT = 'amk_qp_draft_v1';
  const PAD = Object.fromEntries(window.PADS.map(p => [p.key, p]));
  const PAD_SHORT = { designer: 'Designer Floors & Walls', industrial: 'Industrial Flooring', waterproofing: 'Waterproofing' };
  const PAD_CODE = { designer: 'DFW', industrial: 'IND', waterproofing: 'WP' };
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  /* ---------- storage ---------- */
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Could not save. The phone storage may be full.'); return false; } };
  let settings = Object.assign({ coordName: '', coordPhone: '', prefix: 'AMK/QP', seq: 1, gst: 18 }, load(KEY_SET, {}));
  let quotes = load(KEY_QUOTES, []);
  const KEY_APPS = 'amk_qp_applicators_v1';
  let apps = load(KEY_APPS, []);   // applicator profiles saved on this device
  const AMITEK_LINES = ['Amitek Trained Applicator', 'Trained by Amitek', 'Proudly working with Amitek products', 'Amitek Partner Applicator'];
  const HELP_PHONE = '919352850707';
  const urlMode = new URLSearchParams(location.search).get('mode');
  if (urlMode === 'applicator' || urlMode === 'amitek') { settings.mode = urlMode; try { localStorage.setItem(KEY_SET, JSON.stringify(settings)); } catch (e) {} }
  const appOf = x => apps.find(a => a.id === (x || q).appId) || null;
  let q = null;            // the quotation on screen
  let dirty = false;       // changed since last Save

  /* ---------- numbers ---------- */
  const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : null; };
  const money = n => n == null ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const short = n => n == null ? '' : n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

  /* Works out the auto values of one product row. A value the salesperson typed always wins. */
  function calc(r) {
    const cov = num(r.cov), perkg = num(r.perkg), lab = num(r.lab), qty = num(r.qty);
    let mat = num(r.mat), matAuto = false;
    if (mat == null && perkg != null && cov) { mat = perkg / cov; matAuto = true; }
    let aps = num(r.aps), apsAuto = false;
    if (aps == null && (mat != null || lab != null)) { aps = (mat || 0) + (lab || 0); apsAuto = true; }
    const rate = r.unit === 'kg' ? perkg : aps;
    let amt = num(r.amt), amtAuto = false;
    if (amt == null && qty != null && rate != null) { amt = qty * rate; amtAuto = true; }
    return { cov, perkg, mat, matAuto, lab, aps, apsAuto, qty, amt, amtAuto };
  }
  const isUsed = r => ['cov', 'perkg', 'mat', 'lab', 'aps', 'qty', 'amt'].some(k => num(r[k]) != null) || (r.custom && r.name.trim() !== '');
  /* Table columns of the printed quotation: [key, standard heading, width, can it be hidden] */
  const COLS = [['sno', 'S. No.', 8], ['name', 'Product name and description', 0], ['cov', 'Coverage sq ft per kg', 14, 1], ['perkg', 'Per kg cost ₹', 15, 1],
    ['mat', 'Per sq ft material cost ₹', 15, 1], ['lab', 'Per sq ft labour cost ₹', 15, 1], ['aps', 'Apply and supply cost per sq ft ₹', 16, 1], ['qty', 'Quantity kg / sq ft', 16], ['amt', 'Amount ₹', 21]];
  const colOn = c => !(c[3] && q.cols[c[0]] && q.cols[c[0]].off);
  const colName = c => (q.cols[c[0]] && (q.cols[c[0]].label || '').trim()) || c[1];
  const copy = o => JSON.parse(JSON.stringify(o || {}));
  function saveCols() { settings.cols = copy(q.cols); store(KEY_SET, settings); }

  function totals() {
    let sub = 0;
    q.rows.forEach(r => { const c = calc(r); if (c.amt != null) sub += c.amt; });
    const other = num(q.otherAmt); if (other != null) sub += other;
    const gross = sub, dv = Math.max(0, num(q.discVal) || 0);
    const disc = Math.round(Math.min(gross, q.discType === 'amt' ? dv : gross * Math.min(dv, 100) / 100) * 100) / 100;
    sub = gross - disc;   // discount comes off before GST
    const discLabel = 'Discount' + (q.discType === 'amt' ? '' : ' ' + short(Math.min(dv, 100)) + '%');
    const gst = num(q.gst) == null ? 0 : num(q.gst);
    const tax = sub * gst / 100;
    return { gross, disc, discLabel, sub, gst, tax, total: sub + tax };
  }

  /* Indian number words, e.g. 1,25,000.50 -> One Lakh Twenty Five Thousand Rupees and Fifty Paise Only */
  function words(n) {
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
    const three = x => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
    function conv(x) {
      if (x === 0) return 'Zero';
      const parts = []; const cr = Math.floor(x / 1e7); x %= 1e7; const la = Math.floor(x / 1e5); x %= 1e5; const th = Math.floor(x / 1e3); x %= 1e3;
      if (cr) parts.push(conv(cr) + ' Crore'); if (la) parts.push(two(la) + ' Lakh'); if (th) parts.push(two(th) + ' Thousand'); if (x) parts.push(three(x));
      return parts.join(' ');
    }
    const rs = Math.floor(n + 1e-6), ps = Math.round((n - rs) * 100);
    return 'Rupees ' + conv(rs) + (ps ? ' and ' + two(ps) + ' Paise' : '') + ' Only';
  }

  /* ---------- bucket calculator ---------- */
  const PACKS = window.PACKS || [];
  const OTHER = 'other';
  const padSpecs = () => PACKS.filter(s => s.pad === q.pad);
  const specFor = r => padSpecs().find(s => s.name === r.name);
  function calcKey() {
    const list = padSpecs();
    if (q.calc.key === OTHER || list.some(s => s.name === q.calc.key)) return q.calc.key;
    const used = q.rows.find(r => isUsed(r) && specFor(r));
    return used ? used.name : list.length ? list[0].name : OTHER;
  }
  function calcSpec() {
    const key = calcKey();
    if (key !== OTHER) return padSpecs().find(s => s.name === key);
    const kg = num(q.calc.kg), cov = num(q.calc.cov);
    return { name: 'Other product', parts: kg > 0 && cov > 0 ? [{ name: 'Material', unit: 'pack', sizes: [[kg, kg * cov]] }] : [] };
  }
  const wasteFor = s => Math.max(0, num(q.calc.waste) != null ? num(q.calc.waste) : (s.waste || 0));

  /* Fewest packs, taking at most 10% more material than the tightest mix of pack sizes. */
  function bestMix(sizes, needKg) {
    const target = Math.max(1, Math.ceil(needKg - 1e-6)), top = Math.ceil((target + Math.max(...sizes)) * 1.1) + 1;
    const count = new Array(top + 1).fill(Infinity), last = []; count[0] = 0;
    for (let t = 1; t <= top; t++) for (const s of sizes) if (t >= s && count[t - s] + 1 < count[t]) { count[t] = count[t - s] + 1; last[t] = s; }
    let tight = target; while (count[tight] === Infinity) tight++;
    let pick = tight; for (let t = tight; t <= tight * 1.1; t++) if (count[t] < count[pick]) pick = t;
    const mix = {}; for (let t = pick; t > 0; t -= last[t]) mix[last[t]] = (mix[last[t]] || 0) + 1;
    return Object.keys(mix).map(Number).sort((a, b) => b - a).map(kg => ({ kg, n: mix[kg] }));
  }
  /* Packs of one part, for a need in kg */
  function packKg(part, needKg) {
    const all = part.sizes.map(s => s[0]), chosen = num(q.calc.pick[part.name]);
    const sizes = all.includes(chosen) ? [chosen] : all;
    const list = sizes.length === 1 ? [{ kg: sizes[0], n: Math.max(1, Math.ceil(needKg / sizes[0] - 1e-6)) }] : bestMix(sizes, needKg);
    return { part, list, need: needKg, get: Math.round(list.reduce((a, x) => a + x.kg * x.n, 0) * 100) / 100, count: list.reduce((a, x) => a + x.n, 0) };
  }
  function packArea(part, area) {
    const [kg, sqft] = part.sizes[part.sizes.length - 1];   // the biggest pack has the most exact coverage
    return packKg(part, area * kg / sqft);
  }
  const packText = res => res.list.map(x => `${x.n} × ${short(x.kg)} kg`).join(' + ') + ` ${res.part.unit}${res.count > 1 ? 's' : ''}`;
  const partsOf = s => s.parts.filter(p => !p.uv || q.calc.uv);

  function calcResult() {
    const s = calcSpec(), base = num(s.dose ? q.calc.cement : q.calc.area);
    if (!s.parts.length || !(base > 0) || base > 1000000) return null;
    const parts = partsOf(s).map(p => s.dose ? packKg(p, base * s.dose) : packArea(p, base * (1 + wasteFor(s) / 100)));
    return { s, base, parts };
  }
  /* The small "packs" line inside a filled product row */
  function rowPacks(r) {
    const s = specFor(r), qty = num(r.qty);
    if (!s || !(qty > 0) || qty > 1000000) return '';
    let list;
    if (r.unit === 'kg') { if (s.parts.length !== 1) return ''; list = [packKg(s.parts[0], qty)]; }
    else { if (s.dose) return ''; list = partsOf(s).map(p => packArea(p, qty * (1 + wasteFor(s) / 100))); }
    return '<b>Packs needed:</b> ' + list.map(x => esc((list.length > 1 ? x.part.name + ': ' : '') + packText(x)) + (r.unit === 'kg' && x.get > qty ? ` (client gets ${short(x.get)} kg)` : '')).join(' · ');
  }
  function bucketCard() {
    const key = calcKey(), s = calcSpec(), list = padSpecs();
    const input = (label, k, ph) => `<div class="f"><label>${label}</label><input data-calc="${k}" inputmode="decimal" value="${esc(q.calc[k])}" placeholder="${esc(ph || '')}"></div>`;
    return `<h2>Bucket calculator <small>How many packs for this site?</small></h2>
      <div class="f" style="margin-bottom:12px"><label>Product or system</label><select data-calc="key">
        ${list.map(x => `<option${x.name === key ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}
        <option value="${OTHER}"${key === OTHER ? ' selected' : ''}>Other product (type the pack yourself)</option></select>
        ${list.length ? '' : '<div class="help">Pack sizes of these products are not in the price sheet yet. Type them below if you know them.</div>'}</div>
      <div class="grid2">
        ${s.dose ? input('Cement used on site (kg)', 'cement', 'For example: 500') : input('Area of the site (sq ft)', 'area', 'For example: 1000')}
        ${s.dose ? '' : input('Wastage %', 'waste', String(s.waste || 0))}
        ${key === OTHER ? input('One pack has (kg)', 'kg') + input('Coverage (sq ft per kg)', 'cov') : ''}
      </div>
      ${s.parts.some(p => p.uv) ? `<label class="tog" style="margin-top:10px"><input type="checkbox" data-calc="uv"${q.calc.uv ? ' checked' : ''}> Outdoor floor: add the UV-resistant sealer</label>` : ''}
      <div id="bkOut">${bucketOut()}</div>`;
  }
  function bucketOut() {
    const res = calcResult(), s = calcSpec();
    if (!res) return `<div class="help bk-empty">${s.dose ? 'Type the cement weight to see the packs. Crete Bond is 1% of the cement.' : 'Type the area to see how many packs are needed.'}</div>`;
    const rows = res.parts.map(x => `<div class="bk-row"><div class="bk-n">${x.count}<small>${esc(x.part.unit)}${x.count > 1 ? 's' : ''}</small></div>
      <div class="bk-t"><b>${esc(x.part.name)}</b><span>${esc(packText(x))}</span>
        <small>Needed ${short(x.need)} kg · Client buys ${short(x.get)} kg (full packs only)${x.part.info ? ' · ' + esc(x.part.info) : ''}</small></div>
      ${x.part.sizes.length > 1 ? `<select data-pick="${esc(x.part.name)}" aria-label="Pack size for ${esc(x.part.name)}"><option value="">Best mix</option>${x.part.sizes.map(z => `<option value="${z[0]}"${num(q.calc.pick[x.part.name]) === z[0] ? ' selected' : ''}>${z[0]} kg only</option>`).join('')}</select>` : ''}</div>`).join('');
    return `${rows}${s.note ? `<div class="help bk-note">${esc(s.note)}</div>` : ''}
      <button class="btn small" id="bkAdd" type="button" style="margin-top:10px">Add these packs to the quotation</button>
      <div class="help bk-note">The pack list goes into the remarks. For a “material only” product, the quantity in kg is also filled.</div>`;
  }
  function renderBuckets() { const el = $('#bkOut'); if (el) el.innerHTML = bucketOut(); }
  function setCalc(k, v) {
    q.calc[k] = v;
    if (k === 'key') { q.calc.pick = {}; q.calc.waste = ''; $('#bkCard').innerHTML = bucketCard(); }
    else renderBuckets();
    q.rows.forEach(r => refreshItem(r.id));
    changed();
  }
  function addPacks() {
    const res = calcResult(); if (!res) return;
    const title = res.s.name, head = `Packs for ${title} (`;
    const line = head + `${short(res.base)} ${res.s.dose ? 'kg cement' : 'sq ft'}): ` + res.parts.map(x => `${x.part.name} ${packText(x)}`).join('; ') + '.';
    q.remarks = q.remarks.split('\n').filter(l => l.trim() && !l.startsWith(head)).concat(line).join('\n');
    const row = q.rows.find(r => r.name === title);
    if (row && q.pad === 'waterproofing' && row.group === 1 && res.parts.length === 1) {   // material-only products
      const x = res.parts[0], z = x.part.sizes[x.part.sizes.length - 1];
      row.unit = 'kg'; row.qty = String(x.get); if (z[1]) row.cov = String(Math.round(z[1] / z[0] * 100) / 100);
    }
    renderForm(); changed(); toast('Pack list added to the quotation.');
  }

  /* ---------- quotation object ---------- */
  function makeRows(padKey) {
    const rows = [];
    PAD[padKey].groups.forEach((g, gi) => g.items.forEach(it => rows.push(blankRow({ name: it.name, desc: it.desc, group: gi }))));
    return rows;
  }
  function blankRow(o) { return Object.assign({ id: uid(), name: '', desc: '', group: 0, custom: false, cov: '', perkg: '', mat: '', lab: '', aps: '', qty: '', unit: 'sqft', amt: '' }, o); }
  function nextNo(padKey, mode, appId) {
    const d = new Date(); const ym = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0');
    if ((mode || (q && q.mode)) === 'applicator') {
      const ap = apps.find(x => x.id === (appId !== undefined ? appId : q && q.appId));
      const pre = ap ? (ap.prefix || initials(ap.firm)) : 'QT';
      return `${pre}/${PAD_CODE[padKey]}/${ym}/${String(ap ? ap.seq || 1 : 1).padStart(3, '0')}`;
    }
    return `${settings.prefix}/${PAD_CODE[padKey]}/${ym}/${String(settings.seq).padStart(3, '0')}`;
  }
  const initials = s => (String(s || 'QT').match(/[A-Za-z0-9]+/g) || ['QT']).map(w => w[0]).join('').toUpperCase().slice(0, 4) || 'QT';
  function newQuote(padKey) {
    const mode = settings.mode === 'applicator' ? 'applicator' : 'amitek';
    const appId = mode === 'applicator' ? (settings.lastApp && apps.some(x => x.id === settings.lastApp) ? settings.lastApp : (apps[0] ? apps[0].id : '')) : '';
    return {
      id: uid(), pad: padKey, mode, appId, amitekLine: settings.amitekLine || AMITEK_LINES[0], no: nextNo(padKey, mode, appId), noAuto: true, date: today(), created: Date.now(), updated: Date.now(),
      client: { name: '', phone: '', email: '', billing: '', gstin: '', arch: '', archPhone: '', address: '', status: [], type: [] },
      rows: makeRows(padKey), otherDesc: '', otherAmt: '', gst: settings.gst, discType: 'pct', discVal: '', cols: copy(settings.cols), certMark: true,
      calc: { key: '', area: '', waste: '', cement: '', kg: '', cov: '', uv: false, pick: {} },
      delivery: '', remarks: '', sketch: '', terms: Object.assign({}, window.DEFAULT_TERMS),
      coordName: settings.coordName, coordPhone: settings.coordPhone, showBack: false, showAll: false
    };
  }
  function migrate(x) {
    const base = newQuote(x.pad || 'designer');
    const out = Object.assign(base, x);
    out.client = Object.assign(base.client, x.client || {});
    out.terms = Object.assign({}, window.DEFAULT_TERMS, x.terms || {});
    out.rows = (x.rows || base.rows).map(r => blankRow(r));
    out.cols = copy(x.cols);   // old quotations keep the standard columns
    if (!x.mode) { out.mode = 'amitek'; out.appId = ''; }
    return out;
  }

  /* ---------- theme ---------- */
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mixWhite(h, t) { const c = hexRgb(h); return 'rgb(' + c.map(v => Math.round(v * t + 255 * (1 - t))).join(',') + ')'; }
  function themeVars(p) {
    const [r, g, b] = hexRgb(p.accent);
    return `--acc:${p.accent};--tint:${p.tint};--tint2:${mixWhite(p.tint, .5)};--accA:rgba(${r},${g},${b},.96);` +
      `--grad:linear-gradient(90deg, rgb(${r},${g},${b}) 0%, rgba(${r},${g},${b},.94) 46%, rgba(${r},${g},${b},.72) 100%)`;
  }
  function applyTheme() {
    const p = PAD[q.pad];
    document.documentElement.style.cssText = themeVars(p);
    document.querySelector('meta[name=theme-color]').setAttribute('content', p.accent);
    document.querySelectorAll('#padTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.pad === q.pad));
  }

  /* ---------- form ---------- */
  const field = (label, path, opt = {}) => {
    const v = esc(get(path));
    const ph = opt.ph ? ` placeholder="${esc(opt.ph)}"` : '';
    const attrs = `data-path="${path}"${ph}${opt.mode ? ` inputmode="${opt.mode}"` : ''}${opt.type ? ` type="${opt.type}"` : ''}${opt.auto ? ` autocomplete="${opt.auto}"` : ''}`;
    const input = opt.area ? `<textarea ${attrs} rows="${opt.rows || 3}">${v}</textarea>` : `<input ${attrs} value="${v}">`;
    return `<div class="f${opt.full ? ' full' : ''}"><label>${label}</label>${input}${opt.help ? `<div class="help">${opt.help}</div>` : ''}</div>`;
  };
  function get(path) { return path.split('.').reduce((o, k) => o == null ? o : o[k], q); }
  function set(path, val) { const ks = path.split('.'); const last = ks.pop(); const o = ks.reduce((o, k) => o[k], q); o[last] = val; }

  function renderForm() {
    const p = PAD[q.pad];
    const chips = (path, opts) => `<div class="chips">${opts.map(o => `<label><input type="checkbox" data-multi="${path}" value="${esc(o)}"${get(path).includes(o) ? ' checked' : ''}><span class="box-i"></span>${esc(o)}</label>`).join('')}</div>`;
    let html = `
    <div class="card"><h2>Quotation <small>${esc(PAD_SHORT[q.pad])}</small></h2>
      <div class="f" style="margin-bottom:12px"><label>Who gives this quotation?</label>
        <div class="seg" role="radiogroup"><button type="button" data-mode="amitek" aria-pressed="${q.mode !== 'applicator'}">Amitek</button><button type="button" data-mode="applicator" aria-pressed="${q.mode === 'applicator'}">An applicator</button></div>
        <div class="help">${q.mode === 'applicator' ? 'The quotation goes out in the applicator’s name, with the applicator’s billing details.' : 'The quotation goes out in Amitek’s name, with Amitek billing.'}</div></div>
      ${q.mode === 'applicator' ? applicatorCard() : ''}
      <div class="grid2">
        ${field('Quotation number', 'no', { help: 'Made automatically. You can change it.' })}
        ${field('Date', 'date', { type: 'date' })}
      </div></div>

    <div class="card"><h2>Client details</h2>
      <div class="grid2">
        ${field('Client name', 'client.name', { auto: 'off' })}
        ${field('Phone', 'client.phone', { mode: 'tel', type: 'tel', help: 'This number is used for WhatsApp.' })}
        ${field('Email', 'client.email', { type: 'email' })}
        ${field('Billing name', 'client.billing')}
        ${field('GSTIN', 'client.gstin', { ph: 'Leave empty if not known' })}
        ${field('Architect name', 'client.arch')}
        ${field('Architect number', 'client.archPhone', { mode: 'tel', type: 'tel' })}
        ${field('Site address', 'client.address', { area: true, rows: 2, full: true })}
        <div class="f full"><label>Site status</label>${chips('client.status', ['Under construction (UCS)', 'Ready / existing site'])}</div>
        <div class="f full"><label>Site type</label>${chips('client.type', ['Residential', 'Commercial', 'Industrial'])}</div>
      </div></div>

    <div class="card" id="bkCard">${bucketCard()}</div>

    <div class="card"><h2>Products and rates <small id="usedCount"></small></h2>
      <div class="howto">Tap a product to fill its rates. <b>Per sq ft material cost</b> = per kg cost ÷ coverage. <b>Apply and supply cost</b> = material + labour.
      <b>Amount</b> = quantity × rate. These fill by themselves; if you type your own number, your number is used.
      Choose <b>kg</b> when the client buys material only, and <b>sq ft</b> for apply and supply.</div>
      <div id="items"></div>
      <button class="addrow" id="addRow">+ Add another product</button>
      <div class="grid2" style="margin-top:12px">
        ${field('Other expenses (detail)', 'otherDesc', { ph: 'For example: transport, scaffolding' })}
        ${field('Other expenses amount ₹', 'otherAmt', { mode: 'decimal' })}
        ${field('GST %', 'gst', { mode: 'decimal' })}
        <div class="f"><label>Discount (before GST)</label><div class="qty"><input data-path="discVal" inputmode="decimal" value="${esc(q.discVal)}" placeholder="No discount">
          <select data-path="discType" aria-label="Discount type"><option value="pct"${q.discType !== 'amt' ? ' selected' : ''}>%</option><option value="amt"${q.discType === 'amt' ? ' selected' : ''}>₹</option></select></div></div>
      </div>
      ${p.note ? `<div class="howto" style="margin:12px 0 0">${esc(p.note)}</div>` : ''}
    </div>

    <div class="card"><details class="colbox"><summary>Edit table columns</summary>
      <div class="help">Change a heading, or untick a column to leave it off the client’s copy. Totals do not change. Your choice is kept for new quotations.</div>
      ${COLS.map(c => `<div class="colrow"><input type="checkbox" data-colon="${c[0]}" aria-label="Show ${esc(c[1])}"${colOn(c) ? ' checked' : ''}${c[3] ? '' : ' disabled'}><input data-collabel="${c[0]}" value="${esc((q.cols[c[0]] || {}).label || '')}" placeholder="${esc(c[1])}" aria-label="Heading for ${esc(c[1])}"></div>`).join('')}
      <button class="btn ghost small" id="resetCols" type="button">Use standard columns</button></details></div>

    <div class="card"><h2>Total</h2><div class="sum" id="sum"></div></div>

    <div class="card"><h2>Terms and notes</h2>
      <div class="grid2">
        ${field('Delivery schedule', 'delivery', { full: true, ph: 'For example: within 7 days of advance' })}
        ${field('Remarks for the client', 'remarks', { area: true, full: true, ph: 'Shade, thickness, site condition, anything special' })}
        ${field('Payment terms', 'terms.payment', { area: true, rows: 2, full: true })}
        ${field('Freight', 'terms.freight', { area: true, rows: 2, full: true })}
        ${field('Additional work', 'terms.additional', { area: true, rows: 2, full: true })}
        ${field('Pricing', 'terms.pricing', { area: true, rows: 3, full: true })}
        ${field('Quantity', 'terms.quantity', { area: true, rows: 2, full: true })}
        ${field('Application and scope', 'terms.scope', { area: true, rows: 4, full: true })}
      </div>
      <div style="margin-top:10px"><button class="btn ghost small" id="resetTerms">Use standard terms again</button></div>
    </div>

    <div class="card"><h2>${q.mode === 'applicator' ? 'Made by (Amitek staff)' : 'Business coordinator'}</h2>
      <div class="grid2">
        ${field('Name', 'coordName')}
        ${field('Number', 'coordPhone', { mode: 'tel', type: 'tel' })}
      </div>
      <div class="help" style="font-size:12px;color:var(--ink2);margin-top:8px">${q.mode === 'applicator'
        ? 'If you are an Amitek employee making this for an applicator, write your name here. It is not printed on the quotation. The applicator’s own name prints as “Prepared by”.'
        : 'Save your name once in Settings, and it fills by itself in every new quotation.'}</div>
    </div>

    <div class="card"><h2>Back page</h2>
      ${field('Site measurement and sketch notes', 'sketch', { area: true, rows: 5, ph: 'Room sizes, area in sq ft, site notes. This prints in the sketch box on the back page.' })}
      <div class="help" style="font-size:12px;color:var(--ink2);margin-top:8px">Tick <b>Add back page</b> in the preview to add the company and product range page.</div>
    </div>`;
    $('#form').innerHTML = html;
    renderItems();
    renderSum();
  }

  function applicatorCard() {
    const ap = appOf();
    const opts = apps.map(x => `<option value="${x.id}"${x.id === q.appId ? ' selected' : ''}>${esc(x.firm || 'No firm name')}${x.person ? ' – ' + esc(x.person) : ''}</option>`).join('');
    return `<div class="appbox">
      <div class="f"><label>Applicator</label>
        ${apps.length ? `<div class="qty"><select id="appSel"><option value="">Choose the applicator</option>${opts}</select>
          <button type="button" class="btn ghost small" data-appedit="${ap ? ap.id : ''}"${ap ? '' : ' disabled'}>Edit</button></div>` : '<div class="help" style="margin:0 0 6px">No applicator is saved yet. Add the applicator’s business details once, and you can choose them again any time.</div>'}
        <button type="button" class="btn small" data-appedit="new" style="margin-top:8px">+ Add an applicator</button></div>
      ${ap ? `<div class="appsum">${ap.logo ? `<img src="${ap.logo}" alt="">` : ''}<div><b>${esc(ap.firm)}</b><small>${esc([ap.person, ap.phone, ap.gstin ? 'GSTIN ' + ap.gstin : ''].filter(Boolean).join(' · '))}</small>
        ${ap.acno || ap.upi ? '' : '<small class="warn">Bank or UPI details are empty. The client will not know where to pay.</small>'}</div></div>` : ''}
      <div class="f"><label>Amitek line on the quotation</label><select data-path="amitekLine">${AMITEK_LINES.map(l => `<option${l === q.amitekLine ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <div class="help">This shows under the applicator’s name. The footer also says “This quotation is proudly made with Amitek”.</div></div>
      <div class="helpbar"><span>Any problem in making this quotation?</span><button type="button" class="btn wa small" id="btnHelp">Ask Amitek on WhatsApp</button></div>
    </div>`;
  }

  function renderItems(openId) {
    const p = PAD[q.pad];
    let html = '', n = 0, lastGroup = -1;
    q.rows.forEach((r, i) => {
      if (!r.custom && p.groups.length > 1 && r.group !== lastGroup) { html += `<div class="grp-h">${esc(p.groups[r.group].name)}</div>`; lastGroup = r.group; }
      if (r.custom && lastGroup !== 'c') { html += `<div class="grp-h">Other products</div>`; lastGroup = 'c'; }
      n++;
      html += itemHTML(r, n, r.id === openId);
    });
    $('#items').innerHTML = html;
    updateUsed();
  }
  function itemHTML(r, n, open) {
    const c = calc(r);
    const numF = (label, k, auto, ph) => `<div class="f"><label>${label}</label><input data-row="${r.id}" data-k="${k}" inputmode="decimal" value="${esc(r[k])}" placeholder="${auto != null ? esc(short(auto)) + ' (auto)' : (ph || '')}"></div>`;
    return `<div class="item${isUsed(r) ? ' used' : ''}${open ? ' open' : ''}" data-id="${r.id}">
      <button class="item-h" data-toggle="${r.id}" type="button"><span class="no">${n}</span>
        <span class="nm"><b>${esc(r.name || 'New product')}</b><small>${esc(r.desc || ' ')}</small></span>
        <span class="amt" data-amt="${r.id}">${c.amt != null ? '₹ ' + money(c.amt) : ''}</span><span class="chev">▾</span></button>
      <div class="item-b">
        ${r.custom ? `<div class="grid2" style="margin-top:8px">
          <div class="f full"><label>Product name</label><input data-row="${r.id}" data-k="name" value="${esc(r.name)}"></div>
          <div class="f full"><label>Description</label><input data-row="${r.id}" data-k="desc" value="${esc(r.desc)}"></div></div>` : ''}
        <div class="nums">
          ${numF('Coverage sq ft / kg', 'cov')}
          ${numF('Per kg cost ₹', 'perkg')}
          ${numF('Material / sq ft ₹', 'mat', c.matAuto ? c.mat : null)}
          ${numF('Labour / sq ft ₹', 'lab')}
          ${numF('Apply + supply / sq ft ₹', 'aps', c.apsAuto ? c.aps : null)}
          <div class="f"><label>Quantity</label><div class="qty"><input data-row="${r.id}" data-k="qty" inputmode="decimal" value="${esc(r.qty)}">
            <select data-row="${r.id}" data-k="unit"><option value="sqft"${r.unit === 'sqft' ? ' selected' : ''}>sq ft</option><option value="kg"${r.unit === 'kg' ? ' selected' : ''}>kg</option></select></div></div>
          ${numF('Amount ₹', 'amt', c.amtAuto ? c.amt : null)}
        </div>
        <div class="packs" data-packs="${r.id}">${rowPacks(r)}</div>
        <div class="row-act"><span>${r.unit === 'kg' ? 'Amount uses the per kg cost.' : 'Amount uses the apply and supply cost.'}</span>
          <span><button class="btn ghost small" data-clear="${r.id}" type="button">Clear</button>${r.custom ? ` <button class="btn danger small" data-del="${r.id}" type="button">Remove</button>` : ''}</span></div>
      </div></div>`;
  }
  function refreshItem(id, focusKey) {
    const r = q.rows.find(x => x.id === id); if (!r) return;
    const el = document.querySelector(`.item[data-id="${id}"]`); if (!el) return;
    const c = calc(r);
    el.classList.toggle('used', isUsed(r));
    el.querySelector(`[data-packs="${id}"]`).innerHTML = rowPacks(r);
    el.querySelector(`[data-amt="${id}"]`).textContent = c.amt != null ? '₹ ' + money(c.amt) : '';
    const ph = (k, auto, isAuto) => { const inp = el.querySelector(`input[data-k="${k}"]`); if (inp) inp.placeholder = isAuto && auto != null ? short(auto) + ' (auto)' : ''; };
    ph('mat', c.mat, c.matAuto); ph('aps', c.aps, c.apsAuto); ph('amt', c.amt, c.amtAuto);
    el.querySelector('.row-act span').textContent = r.unit === 'kg' ? 'Amount uses the per kg cost.' : 'Amount uses the apply and supply cost.';
    if (r.custom) { el.querySelector('.nm b').textContent = r.name || 'New product'; el.querySelector('.nm small').textContent = r.desc || ' '; }
  }
  function updateUsed() { const u = q.rows.filter(isUsed).length; const el = $('#usedCount'); if (el) el.textContent = u ? `${u} product${u > 1 ? 's' : ''} filled` : 'none filled yet'; }
  function renderSum() {
    const t = totals();
    $('#sum').innerHTML = `${t.disc ? `<div>Amount before discount</div><div>₹ ${money(t.gross)}</div><div>${esc(t.discLabel)}</div><div>− ₹ ${money(t.disc)}</div>` : ''}<div>Total without tax</div><div>₹ ${money(t.sub)}</div><div>Add tax ${short(t.gst)}%</div><div>₹ ${money(t.tax)}</div>
      <div class="big">Total with tax</div><div class="big">₹ ${money(t.total)}</div><div class="words">${t.total ? esc(words(t.total)) : ''}</div>`;
    $('#dockTotal').textContent = '₹ ' + money(t.total);
  }

  /* ---------- A4 sheet ---------- */
  function sheetHTML() {
    const p = PAD[q.pad], C = window.COMPANY, cl = q.client, t = totals();
    const tex = `assets/${p.tex}.jpg`;
    const tick = (arr, v) => `<i class="${arr.includes(v) ? 'on' : ''}"></i>${esc(v)}`;
    const dt = q.date ? q.date.split('-').reverse().join('-') : '';
    const head = `<div class="band" style="background-image:url(${tex});background-position:${p.pos}"><div class="in">
        <div><img class="logo" src="assets/logo-white.png" alt="AMITEK"><div class="div">${esc(p.division)}</div><div class="tag">${esc(p.tag)}</div></div>
        <div class="q"><b>QUOTATION</b><span>${esc(p.title)}</span></div></div></div>
      <div class="contact"><div style="white-space:nowrap">${esc(C.address)}<br>Phone: ${esc(C.phones)}<br>Email: ${esc(C.emails)} · Web: ${esc(C.webs)}</div>
        <div class="meta"><div>No.<em>${esc(q.no)}</em></div><div>Date<em>${esc(dt)}</em></div></div></div>`;
    let foot = `<div class="foot" style="background-image:url(${tex})"><div class="in"><b>${esc(C.footer)}</b><span>24/7 helpline: <b>${esc(C.helpline)}</b></span></div></div>`;
    const AP = q.mode === 'applicator' ? (appOf() || { firm: 'Applicator name', person: '', phone: '', email: '', address: '', gstin: '' }) : null;
    let headOut = head;
    if (AP) {
      const contactBits = [AP.phone ? 'Phone: ' + esc(AP.phone) : '', AP.email ? 'Email: ' + esc(AP.email) : '', AP.gstin ? 'GSTIN: ' + esc(AP.gstin) : ''].filter(Boolean).join(' · ');
      headOut = `<div class="band" style="background-image:url(${tex});background-position:${p.pos}"><div class="in">
          <div class="apphead">${AP.logo ? `<span class="aplogo"><img src="${AP.logo}" alt=""></span>` : ''}<div><div class="apfirm">${esc(AP.firm)}</div>
            <div class="apline">${esc(q.amitekLine || AMITEK_LINES[0]).split(/amitek/i).map(s => s.trim() ? `<span>${s.trim()}</span>` : '').join('<img src="assets/logo-white.png" alt="AMITEK">')}</div>
            <div class="tag">Applying ${esc(p.division.replace(/^AMITEK\s*/, 'Amitek ').toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase()))} products</div></div></div>
          <div class="q"><b>QUOTATION</b><span>${esc(p.title)}</span></div></div></div>
        <div class="contact"><div>${esc(AP.address)}${AP.address ? '<br>' : ''}${contactBits}</div>
          <div class="meta"><div>No.<em>${esc(q.no)}</em></div><div>Date<em>${esc(dt)}</em></div></div></div>`;
      foot = `<div class="foot" style="background-image:url(${tex})"><div class="in"><b>THIS QUOTATION IS PROUDLY MADE WITH AMITEK</b><span>Amitek product helpline: <b>${esc(C.helpline)}</b></span></div></div>`;
    }
    const client = `<div class="box"><table class="cl">
      <colgroup><col style="width:24mm"><col style="width:56mm"><col style="width:16mm"><col style="width:18mm"><col style="width:26mm"><col style="width:13mm"><col></colgroup>
      <tr><td class="sec" colspan="7">CLIENT DETAILS</td></tr>
      <tr><td class="lbl">Client name</td><td class="v">${esc(cl.name)}</td><td class="lbl">Phone</td><td class="v" colspan="2">${esc(cl.phone)}</td><td class="lbl">Email</td><td class="v">${esc(cl.email)}</td></tr>
      <tr><td class="lbl">Billing name</td><td class="v" colspan="2">${esc(cl.billing)}</td><td class="lbl" colspan="2">GSTIN</td><td class="v" colspan="2">${esc(cl.gstin)}</td></tr>
      <tr><td class="lbl">Architect name</td><td class="v" colspan="2">${esc(cl.arch)}</td><td class="lbl" colspan="2">Architect number</td><td class="v" colspan="2">${esc(cl.archPhone)}</td></tr>
      <tr><td class="lbl">Site address</td><td class="v" colspan="6">${esc(cl.address)}</td></tr>
      <tr><td class="lbl">Site status</td><td colspan="2" class="chk">${tick(cl.status, 'Under construction (UCS)')}${tick(cl.status, 'Ready / existing site')}</td>
        <td class="lbl">Site type</td><td colspan="3" class="chk">${tick(cl.type, 'Residential')}${tick(cl.type, 'Commercial')}${tick(cl.type, 'Industrial')}</td></tr></table></div>`;

    // product rows: only filled rows, unless "show all" is on
    const show = q.rows.filter(r => q.showAll || isUsed(r));
    const cols = COLS.filter(colOn), nc = cols.length, has = k => cols.some(c => c[0] === k);
    let body = '', n = 0, lastGroup = -1;
    show.forEach(r => {
      if (!r.custom && p.groups.length > 1 && r.group !== lastGroup) { body += `<tr class="grp"><td colspan="${nc}">${esc(p.groups[r.group].name)}</td></tr>`; lastGroup = r.group; }
      const c = calc(r); n++;
      const cell = (k, v, extra) => has(k) ? `<td class="r${extra || ''}">${v == null ? '' : money(v)}</td>` : '';
      body += `<tr><td class="n">${n}</td><td class="p"><b>${esc(r.name)}</b>${r.desc ? `<small>${esc(r.desc)}</small>` : ''}</td>
        ${has('cov') ? `<td class="r">${c.cov == null ? '' : short(c.cov)}</td>` : ''}${cell('perkg', c.perkg)}${cell('mat', c.mat)}${cell('lab', c.lab)}${cell('aps', c.aps)}
        <td class="r">${c.qty == null ? '' : short(c.qty) + `<u>${r.unit === 'kg' ? 'kg' : 'sq ft'}</u>`}</td>${cell('amt', c.amt, ' a')}</tr>`;
    });
    if (!show.length) body += `<tr><td class="n">1</td><td class="p" colspan="${nc - 1}" style="color:#8C99A6">Fill a product in the form to see it here.</td></tr>`;
    if (q.otherDesc || num(q.otherAmt) != null) {
      n++; body += `<tr><td class="n">${n}</td><td class="p"><b>Other expenses</b>${q.otherDesc ? `<small>${esc(q.otherDesc)}</small>` : ''}</td>${'<td></td>'.repeat(nc - 3)}<td class="r a">${money(num(q.otherAmt))}</td></tr>`;
    }
    const totRow = (label, val, cls) => `<tr class="tot${cls || ''}"><td colspan="${nc - 2}">${label}</td><td class="r" colspan="2">${val}</td></tr>`;
    const prod = `<div class="box"><table class="prod">
      <colgroup>${cols.map(c => c[2] ? `<col style="width:${c[2]}mm">` : '<col>').join('')}</colgroup>
      <tr>${cols.map(c => `<th>${esc(colName(c))}</th>`).join('')}</tr>
      ${body}
      ${t.disc ? totRow('Amount before discount', '₹ ' + money(t.gross)) + totRow(esc(t.discLabel), '− ₹ ' + money(t.disc), ' disc') : ''}
      ${totRow('Total without tax', '₹ ' + money(t.sub))}
      ${totRow('Add tax ' + short(t.gst) + '%', '₹ ' + money(t.tax))}
      ${totRow('Total with tax', '₹ ' + money(t.total), ' big')}</table></div>`;
    const wordsLine = t.total ? `<div class="inwords"><b>In words:</b> ${esc(words(t.total))}</div>` : '';
    const note = p.note ? `<div class="note">${esc(p.note)}</div>` : '';
    const remarks = q.remarks.trim() ? `<div class="remarks"><b>Remarks: </b>${esc(q.remarks)}</div>` : '';
    const T = q.terms;
    const terms = `<div class="box"><table class="terms"><colgroup><col style="width:25mm"><col><col style="width:24mm"><col style="width:58mm"></colgroup>
      <tr><td class="sec" colspan="4">TERMS AND CONDITIONS</td></tr>
      <tr><td class="k">Payment terms</td><td>${esc(T.payment)}</td><td class="k">Delivery schedule</td><td><b>${esc(q.delivery)}</b></td></tr>
      <tr><td class="k">Freight</td><td>${esc(T.freight)}</td><td class="k">Additional work</td><td>${esc(T.additional)}</td></tr>
      <tr><td class="k">Pricing</td><td colspan="3">${esc(T.pricing)}</td></tr>
      <tr><td class="k">Quantity</td><td colspan="3">${esc(T.quantity)}</td></tr>
      <tr><td class="k">Application and scope</td><td colspan="3">${esc(T.scope)}</td></tr></table></div>`;
    const B = C.bank;
    let bill = `<div class="box"><table class="bill"><colgroup><col style="width:22mm"><col style="width:42mm"><col style="width:18mm"><col><col style="width:16mm"><col style="width:36mm"></colgroup>
      <tr><td class="sec" colspan="6">BILLING AND PAYMENT</td></tr>
      <tr><td colspan="6">Billing will be done from <b>${esc(B.billingCo)}</b>, the sister concern of Amitek.</td></tr>
      <tr><td class="k">GSTIN</td><td class="big">${B.gstin}</td><td class="k">A/C No.</td><td class="big">${B.acno}</td><td class="k">IFSC</td><td class="big">${B.ifsc}</td></tr>
      <tr><td class="k">Bank</td><td>${esc(B.bank)}</td><td class="k">Branch</td><td>${esc(B.branch)}</td><td class="k">Type</td><td>${esc(B.type)}</td></tr>
      <tr><td class="k">A/C holder</td><td><b>${esc(B.holder)}</b></td><td class="k">Address</td><td colspan="3">${esc(C.address)}</td></tr>
      <tr><td colspan="6"><b>Note: All payments must be made to ${esc(B.billingCo)}</b></td></tr></table></div>`;
    if (AP) {
      const row = (k, v, big) => `<td class="k">${k}</td><td${big ? ' class="big"' : ''}>${esc(v || '')}</td>`;
      bill = `<div class="box"><table class="bill"><colgroup><col style="width:22mm"><col style="width:42mm"><col style="width:18mm"><col><col style="width:16mm"><col style="width:36mm"></colgroup>
        <tr><td class="sec" colspan="6">BILLING AND PAYMENT</td></tr>
        <tr><td colspan="6">Billing will be done by <b>${esc(AP.firm)}</b>.</td></tr>
        <tr>${row('GSTIN', AP.gstin, 1)}${row('A/C No.', AP.acno, 1)}${row('IFSC', AP.ifsc, 1)}</tr>
        <tr>${row('Bank', AP.bank)}${row('Branch', AP.branch)}${row('UPI', AP.upi)}</tr>
        <tr><td class="k">A/C holder</td><td><b>${esc(AP.holder || AP.firm)}</b></td><td class="k">Address</td><td colspan="3">${esc(AP.address)}</td></tr>
        <tr><td colspan="6"><b>Note: All payments must be made to ${esc(AP.holder || AP.firm)}</b></td></tr></table></div>
        <div class="apnote">This quotation, the work and the bill are from ${esc(AP.firm)}. Amitek makes the products named in it.</div>`;
    }
    const sign = AP ? `<div class="sign"><div class="bc"><b style="font-size:7.8pt">Prepared by</b><div>Name:<em>${esc(AP.person || AP.firm)}</em></div><div>Number:<em>${esc(AP.phone)}</em></div></div>
      <div class="line">${esc(AP.firm)}<small>Signature</small></div><div class="line">Client acceptance<small>Stamp and signature</small></div></div>` : `<div class="sign"><div class="bc"><b style="font-size:7.8pt">Business Coordinator</b><div>Name:<em>${esc(q.coordName)}</em></div><div>Number:<em>${esc(q.coordPhone)}</em></div></div>
      <div class="line">Business Coordinator<small>Signature</small></div><div class="line">Client acceptance<small>Stamp and signature</small></div></div>`;
    let out = `<section class="page"><div class="wm" style="background-image:url(${tex})"></div>${headOut}${!AP && q.certMark !== false ? `<div class="certmark" aria-hidden="true"><div><small>GOVT RECOGNISED</small><b>STAR EXPORT HOUSE</b><small>MANUFACTURER OF SPECIALITY COATINGS</small></div></div>` : ''}<div class="body">${client}${prod}${wordsLine}${note}${remarks}${terms}${bill}${sign}</div>${foot}</section>`;

    if (q.showBack) {
      const cols = window.RANGE.map(rg => `<div class="col${rg.key === p.key ? ' on' : ''}"><small>${esc(rg.small)}</small><h3>${esc(rg.title)}${rg.key === p.key ? '<em>THIS PAD</em>' : ''}</h3><ul>${rg.items.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul></div>`).join('');
      out += `<section class="page back"><div class="wm" style="background-image:url(${tex})"></div>
        <div class="band hero" style="background-image:url(${tex});background-position:${p.pos}"><div class="in"><img class="logo" src="assets/logo-white.png" alt="AMITEK">
          <h1>WATERPROOFING &amp; SEAMLESS FLOORING</h1><p>Complete Waterproofing · Terrazzino Floors · Terrazzo Floors · Lime Araish Walls</p></div></div>
        <div class="stats"><div><b>22</b><span>EXPORT COUNTRIES</span></div><div><b>3</b><span>FACTORIES · INDIA &amp; UAE</span></div><div><b>30</b><span>YEARS OF TRUST</span></div></div>
        <div class="units">UNITS · JAIPUR · MUNDRA · PARBATSAR · DUBAI</div>
        <div class="range">${cols}</div>
        <div class="sketch"><div class="hd">SITE MEASUREMENT AND SKETCH<span>Area, sizes and site notes for this quotation</span></div><div class="grid">${esc(q.sketch)}</div></div>
        ${AP ? `<div class="contactb"><div><b>Your applicator</b><br>${esc(AP.firm)}<br>${esc(AP.person || '')}${AP.person ? '<br>' : ''}${esc(AP.phone || '')}</div>
          <div><b>Products by</b><br>AMITEK<br>24/7 helpline ${esc(C.helpline)}</div><div><b>Website</b><br>www.amitekseamlessfloorings.com</div></div>` : `<div class="contactb"><div><b>Call or WhatsApp</b><br>+91 93528 50707<br>+91 92515 54682<br>+91 78775 99998</div>
          <div><b>Email</b><br>sales@amitekseamlessfloorings.com<br><b>Companies</b><br>APP Paint Chemicals Pvt. Ltd.<br>Amitek Seamless Floorings LLP</div>
          <div><b>Website</b><br>www.amitekseamlessfloorings.com</div></div>`}${foot}</section>`;
    }
    return out;
  }
  let pvTimer = null;
  function renderPreview(now) {
    clearTimeout(pvTimer);
    const run = () => { const s = $('#sheet'); s.style.cssText = themeVars(PAD[q.pad]); s.innerHTML = sheetHTML(); fit(); };
    if (now) run(); else pvTimer = setTimeout(run, 120);
  }
  function fit() {
    const box = $('#pvScroll'), fitEl = $('#pvFit'), s = $('#sheet');
    if (!box.clientWidth) return;
    const w = s.scrollWidth || 794, h = s.scrollHeight;
    const scale = Math.min(1, (box.clientWidth - 36) / w);
    s.style.transform = `scale(${scale})`; s.style.transformOrigin = 'top left';
    fitEl.style.width = (w * scale) + 'px'; fitEl.style.height = (h * scale) + 'px';
  }

  /* ---------- events ---------- */
  function changed() { dirty = true; q.updated = Date.now(); store(KEY_DRAFT, q); renderSum(); renderPreview(); }

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.calc) { if (t.type !== 'checkbox' && t.tagName !== 'SELECT') setCalc(t.dataset.calc, t.value); return; }
    if (t.dataset.collabel) { (q.cols[t.dataset.collabel] = q.cols[t.dataset.collabel] || {}).label = t.value; saveCols(); changed(); return; }
    if (t.dataset.path) { set(t.dataset.path, t.value); if (t.dataset.path === 'no') q.noAuto = false; changed(); return; }
    if (t.dataset.row) { const r = q.rows.find(x => x.id === t.dataset.row); r[t.dataset.k] = t.value; refreshItem(r.id); updateUsed(); changed(); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.calc && (t.type === 'checkbox' || t.tagName === 'SELECT')) { setCalc(t.dataset.calc, t.type === 'checkbox' ? t.checked : t.value); return; }
    if (t.dataset.pick) { q.calc.pick[t.dataset.pick] = t.value; renderBuckets(); q.rows.forEach(r => refreshItem(r.id)); changed(); return; }
    if (t.dataset.colon) { (q.cols[t.dataset.colon] = q.cols[t.dataset.colon] || {}).off = !t.checked; saveCols(); changed(); return; }
    if (t.dataset.multi) { const arr = get(t.dataset.multi); const i = arr.indexOf(t.value); if (t.checked && i < 0) arr.push(t.value); if (!t.checked && i >= 0) arr.splice(i, 1); changed(); }
    if (t.id === 'appSel') {
      q.appId = t.value; settings.lastApp = t.value; store(KEY_SET, settings);
      if (q.noAuto && !quotes.some(x => x.id === q.id)) q.no = nextNo(q.pad);
      renderForm(); changed(); return;
    }
    if (t.dataset.path === 'amitekLine') { settings.amitekLine = t.value; store(KEY_SET, settings); }
    if (t.dataset.row && t.tagName === 'SELECT') { const r = q.rows.find(x => x.id === t.dataset.row); r[t.dataset.k] = t.value; refreshItem(r.id); changed(); }
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.toggle) { const el = t.closest('.item'); el.classList.toggle('open'); if (el.classList.contains('open')) { const f = el.querySelector('input'); f && setTimeout(() => f.focus({ preventScroll: true }), 30); } return; }
    if (t.dataset.clear) { const r = q.rows.find(x => x.id === t.dataset.clear); ['cov', 'perkg', 'mat', 'lab', 'aps', 'qty', 'amt'].forEach(k => r[k] = ''); renderItems(r.id); changed(); return; }
    if (t.dataset.del) { q.rows = q.rows.filter(x => x.id !== t.dataset.del); renderItems(); changed(); return; }
    if (t.id === 'bkAdd') { addPacks(); return; }
    if (t.id === 'resetCols') { q.cols = {}; saveCols(); renderForm(); document.querySelector('.colbox').open = true; changed(); return; }
    if (t.id === 'addRow') { const r = blankRow({ custom: true }); q.rows.push(r); renderItems(r.id); changed(); const el = document.querySelector(`.item[data-id="${r.id}"] input`); el && el.focus(); return; }
    if (t.dataset.mode) {
      if (t.dataset.mode === q.mode) return;
      q.mode = t.dataset.mode; settings.mode = q.mode; store(KEY_SET, settings);
      if (q.mode === 'applicator' && !q.appId) q.appId = settings.lastApp && apps.some(x => x.id === settings.lastApp) ? settings.lastApp : (apps[0] ? apps[0].id : '');
      if (q.noAuto && !quotes.some(x => x.id === q.id)) q.no = nextNo(q.pad);
      renderForm(); changed(); return;
    }
    if (t.dataset.appedit) { openApplicator(t.dataset.appedit === 'new' ? null : t.dataset.appedit); return; }
    if (t.id === 'btnHelp') {
      const msg = `Namaste Amitek team, mujhe quotation banane mein madad chahiye.${q.no ? '\nQuotation: ' + q.no : ''}${appOf() ? '\nApplicator: ' + appOf().firm : ''}`;
      window.open(`https://wa.me/${HELP_PHONE}?text=${encodeURIComponent(msg)}`, '_blank'); return;
    }
    if (t.id === 'resetTerms') { q.terms = Object.assign({}, window.DEFAULT_TERMS); renderForm(); changed(); toast('Standard terms are back.'); return; }
  });

  $('#padTabs').innerHTML = window.PADS.map(p => `<button role="tab" data-pad="${p.key}"><span class="l">${esc(PAD_SHORT[p.key])}</span><span class="s">${esc(PAD_SHORT[p.key].split(' ')[0])}</span></button>`).join('');
  $('#padTabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.dataset.pad === q.pad) return;
    const used = q.rows.filter(isUsed).length;
    if (used && !confirm(`This quotation has ${used} filled product(s). Changing the pad starts a new quotation for ${PAD_SHORT[b.dataset.pad]}. Save the current one first?\n\nOK = save it and switch.  Cancel = stay here.`)) return;
    if (used) saveQuote(true);
    startNew(b.dataset.pad);
  });
  $('#optBack').addEventListener('change', e => { q.showBack = e.target.checked; changed(); });
  $('#optAll').addEventListener('change', e => { q.showAll = e.target.checked; changed(); });
  $('#optCert').addEventListener('change', e => { q.certMark = e.target.checked; changed(); });
  $('#btnNew').addEventListener('click', () => {
    if (dirty && q.rows.some(isUsed) && !confirm('Start a new quotation? Changes that are not saved will be lost.')) return;
    startNew(q.pad);
  });
  $('#btnSave').addEventListener('click', () => saveQuote());
  $('#btnPrint').addEventListener('click', () => { renderPreview(true); record('print'); setTimeout(() => window.print(), 150); });
  $('#btnPdf').addEventListener('click', makePdf);
  $('#btnWa').addEventListener('click', sendWhatsApp);
  $('#btnList').addEventListener('click', openList);
  $('#btnSettings').addEventListener('click', openSettings);
  $('#btnView').addEventListener('click', () => { document.body.classList.toggle('pv-open'); $('#btnView').textContent = document.body.classList.contains('pv-open') ? 'Back to form' : 'See preview'; renderPreview(true); });
  window.addEventListener('resize', () => fit());
  window.addEventListener('beforeprint', () => renderPreview(true));
  window.addEventListener('beforeunload', e => { if (dirty && q.rows.some(isUsed)) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- save / open ---------- */
  function startNew(padKey) { q = newQuote(padKey); dirty = false; store(KEY_DRAFT, q); loadIntoScreen(); }
  function loadIntoScreen() {
    applyTheme(); renderForm(); $('#optBack').checked = !!q.showBack; $('#optAll').checked = !!q.showAll; $('#optCert').checked = q.certMark !== false; renderPreview(true);
    $('#savedCount').textContent = quotes.length; window.scrollTo({ top: 0 });
  }
  function saveQuote(silent) {
    q.updated = Date.now();
    const i = quotes.findIndex(x => x.id === q.id);
    if (i >= 0) quotes[i] = JSON.parse(JSON.stringify(q));
    else {
      quotes.unshift(JSON.parse(JSON.stringify(q)));
      if (q.noAuto) {
        const ap = q.mode === 'applicator' && appOf();
        if (ap) { ap.seq = (ap.seq || 1) + 1; store(KEY_APPS, apps); } else if (q.mode !== 'applicator') { settings.seq++; store(KEY_SET, settings); }
      }
    }
    record('saved');
    if (store(KEY_QUOTES, quotes)) { dirty = false; $('#savedCount').textContent = quotes.length; if (!silent) toast('Quotation saved on this device.'); }
  }
  function openList() {
    const draw = (filter = '') => {
      const f = filter.toLowerCase();
      const list = quotes.filter(x => !f || [x.no, x.client.name, x.client.phone, x.client.address].join(' ').toLowerCase().includes(f));
      const items = list.map(x => {
        const prev = q; q = migrate(x); const t = totals(); q = prev;
        return `<div class="qitem"><span class="bar" style="background:${PAD[x.pad].accent}"></span>
          <div><b>${esc(x.client.name || 'No client name')}</b><small>${x.mode === 'applicator' && appOf(x) ? esc(appOf(x).firm) + ' · ' : ''}${esc(x.no)} · ${esc(PAD_SHORT[x.pad])} · ${esc((x.date || '').split('-').reverse().join('-'))} · ₹ ${money(t.total)}</small></div>
          <div class="acts"><button class="btn small" data-open="${x.id}">Open</button><button class="btn ghost small" data-copy="${x.id}">Copy</button><button class="btn danger small" data-rm="${x.id}">Delete</button></div></div>`;
      }).join('');
      $('#qlist').innerHTML = items || `<div class="empty">${quotes.length ? 'No quotation matches this search.' : 'No saved quotations yet. Fill one and press Save.'}</div>`;
    };
    modal(`<div class="m-head"><div><h3>Saved quotations</h3><p class="sub">These are saved in this browser on this device only. Use Backup to keep a copy safe.</p></div><button class="btn ghost small" data-close>Close</button></div>
      <div class="f"><input id="qsearch" placeholder="Search by client, number, phone or address"></div><div class="qlist" id="qlist"></div>
      <div class="m-foot"><button class="btn ghost small" id="bkExport">Backup (download file)</button><label class="btn ghost small" style="cursor:pointer">Restore from backup<input type="file" id="bkImport" accept=".json,application/json" hidden></label></div>`);
    draw();
    $('#qsearch').addEventListener('input', e => draw(e.target.value));
    $('#qlist').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.open) {
        if (dirty && q.rows.some(isUsed) && !confirm('Open this quotation? Changes on screen that are not saved will be lost.')) return;
        q = migrate(JSON.parse(JSON.stringify(quotes.find(x => x.id === b.dataset.open)))); dirty = false; closeModal(); loadIntoScreen();
      }
      if (b.dataset.copy) {
        const src = migrate(JSON.parse(JSON.stringify(quotes.find(x => x.id === b.dataset.copy))));
        src.id = uid(); src.no = nextNo(src.pad, src.mode, src.appId); src.noAuto = true; src.date = today(); src.created = src.updated = Date.now();
        q = src; dirty = true; closeModal(); loadIntoScreen(); toast('A copy is open with a new number. Press Save to keep it.');
      }
      if (b.dataset.rm) {
        const x = quotes.find(y => y.id === b.dataset.rm);
        if (!confirm(`Delete quotation ${x.no} for ${x.client.name || 'no name'}? This cannot be undone.`)) return;
        quotes = quotes.filter(y => y.id !== b.dataset.rm); store(KEY_QUOTES, quotes); $('#savedCount').textContent = quotes.length; draw($('#qsearch').value);
      }
    });
    $('#bkExport').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ app: 'amitek-quotation-pad', version: 1, exported: new Date().toISOString(), settings, quotes }, null, 1)], { type: 'application/json' });
      download(blob, `Amitek_Quotations_Backup_${today()}.json`);
    });
    $('#bkImport').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      file.text().then(txt => {
        const data = JSON.parse(txt); if (!Array.isArray(data.quotes)) throw new Error('bad file');
        const have = new Set(quotes.map(x => x.id)); let added = 0;
        data.quotes.forEach(x => { if (!have.has(x.id)) { quotes.push(x); added++; } });
        quotes.sort((a, b) => b.updated - a.updated); store(KEY_QUOTES, quotes); $('#savedCount').textContent = quotes.length; draw();
        toast(`${added} quotation(s) added from the backup.`);
      }).catch(() => toast('This file is not an Amitek quotation backup.'));
    });
  }
  function openSettings() {
    modal(`<div class="m-head"><div><h3>Settings</h3><p class="sub">These are used for every new quotation on this device.</p></div><button class="btn ghost small" data-close>Close</button></div>
      <div class="grid2">
        <div class="f"><label>Your name (business coordinator)</label><input id="sName" value="${esc(settings.coordName)}"></div>
        <div class="f"><label>Your number</label><input id="sPhone" inputmode="tel" value="${esc(settings.coordPhone)}"></div>
        <div class="f"><label>Quotation number start</label><input id="sPrefix" value="${esc(settings.prefix)}"><div class="help">Example: ${esc(nextNo(q.pad))}</div></div>
        <div class="f"><label>Next serial number</label><input id="sSeq" inputmode="numeric" value="${settings.seq}"></div>
        <div class="f"><label>Standard GST %</label><input id="sGst" inputmode="decimal" value="${settings.gst}"></div>
      </div>
      <div class="m-foot"><button class="btn" id="sSave">Save settings</button></div>`);
    $('#sSave').addEventListener('click', () => {
      settings.coordName = $('#sName').value.trim(); settings.coordPhone = $('#sPhone').value.trim();
      settings.prefix = $('#sPrefix').value.trim() || 'AMK/QP'; settings.seq = Math.max(1, parseInt($('#sSeq').value, 10) || 1);
      settings.gst = num($('#sGst').value) == null ? 18 : num($('#sGst').value);
      store(KEY_SET, settings);
      if (!q.coordName) q.coordName = settings.coordName; if (!q.coordPhone) q.coordPhone = settings.coordPhone;
      if (q.noAuto && !quotes.some(x => x.id === q.id)) q.no = nextNo(q.pad);
      closeModal(); renderForm(); changed(); toast('Settings saved.');
    });
  }
  function openApplicator(id) {
    const ap = id ? Object.assign({}, apps.find(x => x.id === id)) : { id: uid(), firm: '', person: '', phone: '', email: '', address: '', gstin: '', holder: '', bank: '', acno: '', ifsc: '', branch: '', upi: '', logo: '', prefix: '', seq: 1 };
    const f = (label, k, o = {}) => `<div class="f${o.full ? ' full' : ''}"><label>${label}</label>${o.area ? `<textarea data-ap="${k}" rows="2">${esc(ap[k])}</textarea>` : `<input data-ap="${k}" value="${esc(ap[k])}"${o.mode ? ` inputmode="${o.mode}"` : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>`}${o.help ? `<div class="help">${o.help}</div>` : ''}</div>`;
    modal(`<div class="m-head"><div><h3>${id ? 'Edit applicator' : 'Add an applicator'}</h3><p class="sub">These details print on the quotation in place of Amitek’s. They are saved on this device.</p></div><button class="btn ghost small" data-close>Close</button></div>
      <div class="grid2">
        ${f('Firm or business name', 'firm', { full: true, ph: 'For example: Shree Ram Waterproofing Works' })}
        ${f('Owner or contact person', 'person')}${f('Phone', 'phone', { mode: 'tel' })}
        ${f('Email', 'email')}${f('GSTIN', 'gstin', { ph: 'Leave empty if not registered' })}
        ${f('Business address', 'address', { area: true, full: true })}
        <div class="f full"><label>Logo (optional)</label><div class="logo-pick"><span id="apLogoPrev">${ap.logo ? `<img src="${ap.logo}" alt="">` : 'No logo'}</span>
          <label class="btn ghost small" style="cursor:pointer">Choose image<input type="file" id="apLogo" accept="image/*" hidden></label>
          <button type="button" class="btn ghost small" id="apLogoRm">Remove</button></div><div class="help">A logo with a clear or white background looks best.</div></div>
        <div class="grp-h full" style="margin:6px 0 0">Payment details for the client</div>
        ${f('Account holder name', 'holder')}${f('Bank name', 'bank')}
        ${f('Account number', 'acno', { mode: 'numeric' })}${f('IFSC', 'ifsc')}
        ${f('Branch', 'branch')}${f('UPI ID', 'upi', { ph: 'name@bank' })}
        <div class="grp-h full" style="margin:6px 0 0">Quotation number</div>
        ${f('Number start', 'prefix', { ph: initials(ap.firm || 'QT'), help: 'Leave empty to use the first letters of the firm name.' })}
        ${f('Next serial number', 'seq', { mode: 'numeric' })}
      </div>
      <div class="m-foot">${id ? '<button class="btn danger small" id="apDel">Delete applicator</button>' : ''}<button class="btn" id="apSave">Save applicator</button></div>`);
    $('#apLogo').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const img = new Image(); img.onload = () => {
        const s = Math.min(1, 360 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ap.logo = c.toDataURL('image/png'); $('#apLogoPrev').innerHTML = `<img src="${ap.logo}" alt="">`; URL.revokeObjectURL(img.src);
      }; img.src = URL.createObjectURL(file);
    });
    $('#apLogoRm').addEventListener('click', () => { ap.logo = ''; $('#apLogoPrev').textContent = 'No logo'; });
    $('#apSave').addEventListener('click', () => {
      document.querySelectorAll('[data-ap]').forEach(i => { ap[i.dataset.ap] = i.value.trim(); });
      if (!ap.firm) { toast('Please write the firm or business name.'); return; }
      ap.seq = Math.max(1, parseInt(ap.seq, 10) || 1);
      const i = apps.findIndex(x => x.id === ap.id); if (i >= 0) apps[i] = ap; else apps.push(ap);
      store(KEY_APPS, apps);
      q.appId = ap.id; settings.lastApp = ap.id; store(KEY_SET, settings);
      if (q.noAuto && !quotes.some(x => x.id === q.id)) q.no = nextNo(q.pad);
      closeModal(); renderForm(); changed(); toast('Applicator saved.');
    });
    const del = $('#apDel'); if (del) del.addEventListener('click', () => {
      if (!confirm(`Delete ${ap.firm}? Saved quotations stay, but they will not show this applicator’s details any more.`)) return;
      apps = apps.filter(x => x.id !== ap.id); store(KEY_APPS, apps); if (q.appId === ap.id) q.appId = ''; closeModal(); renderForm(); changed();
    });
  }
  function modal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveQuote(); } });

  /* ---------- PDF and WhatsApp ---------- */
  const fileName = () => `${q.mode === 'applicator' && appOf() ? appOf().firm.replace(/[^\w-]+/g, '_').slice(0, 24) : 'Amitek'}_Quotation_${(q.no || 'draft').replace(/[^\w-]+/g, '-')}_${(q.client.name || 'client').replace(/[^\w-]+/g, '_').slice(0, 30)}.pdf`;
  async function buildPdfBlob() {
    if (!window.html2pdf) throw new Error('The PDF maker did not load. Check the internet and try again, or use Print and choose "Save as PDF".');
    // html2pdf copies this element into its own hidden overlay, so it must not be placed off screen.
    const stage = document.createElement('div'); stage.className = 'sheet pdfmode'; stage.style.cssText = themeVars(PAD[q.pad]) + ';width:210mm;background:#fff';
    stage.innerHTML = sheetHTML();
    await Promise.all([...stage.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    try {
      return await window.html2pdf().set({
        margin: 0, filename: fileName(), image: { type: 'jpeg', quality: .95 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0, letterRendering: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css'], after: '.page' }
      }).from(stage).outputPdf('blob');
    } finally { stage.remove(); }
  }
  async function makePdf() {
    const b = $('#btnPdf'); b.disabled = true; const old = b.textContent; b.textContent = 'Making…';
    try {
      const blob = await buildPdfBlob(); const file = new File([blob], fileName(), { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
        await navigator.share({ files: [file], title: 'Amitek Quotation ' + q.no, text: shareText() }).catch(() => {});
      } else download(blob, fileName());
      if (dirty) saveQuote(true); else record('pdf');
    } catch (err) { toast(err.message || 'Could not make the PDF.'); }
    finally { b.disabled = false; b.textContent = old; }
  }
  function shareText() {
    const t = totals(); const p = PAD[q.pad];
    const lines = q.rows.filter(isUsed).map((r, i) => { const c = calc(r); return `${i + 1}. ${r.name}${c.qty != null ? ` – ${short(c.qty)} ${r.unit === 'kg' ? 'kg' : 'sq ft'}` : ''}${c.amt != null ? ` – ₹${money(c.amt)}` : ''}`; });
    const AP = q.mode === 'applicator' && appOf();
    return [AP ? `*${AP.firm} – Quotation ${q.no}*` : `*AMITEK – Quotation ${q.no}*`, `${p.title.charAt(0) + p.title.slice(1).toLowerCase()}`, q.client.name ? `Client: ${q.client.name}` : '', '',
      ...lines, num(q.otherAmt) != null ? `Other expenses: ₹${money(num(q.otherAmt))}` : '', '',
      t.disc ? `${t.discLabel}: − ₹${money(t.disc)}` : '', `Total without tax: ₹${money(t.sub)}`, `GST ${short(t.gst)}%: ₹${money(t.tax)}`, `*Total with tax: ₹${money(t.total)}*`, '',
      AP ? `${AP.person || AP.firm}${AP.phone ? ' · ' + AP.phone : ''}` : (q.coordName ? `${q.coordName}${q.coordPhone ? ' · ' + q.coordPhone : ''}` : ''), AP ? `${q.amitekLine || AMITEK_LINES[0]}` : `Amitek · 24/7 helpline ${window.COMPANY.helpline}`].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  }
  function sendWhatsApp() {
    let ph = (q.client.phone || '').replace(/\D/g, '');
    if (ph.length === 10) ph = '91' + ph;
    record('whatsapp');
    window.open(`https://wa.me/${ph}?text=${encodeURIComponent(shareText())}`, '_blank');
    toast(ph ? 'WhatsApp opened with the summary. Use PDF to send the full quotation file.' : 'No client phone number, so choose the chat in WhatsApp.');
  }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  let toastTimer; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200); }

  /* ---------- company record (Google Sheet) ----------
     Each save, PDF, WhatsApp or print sends a copy of the quotation to the company Google Sheet.
     It runs quietly in the background. If there is no internet, it waits and sends later. */
  const KEY_QUEUE = 'amk_qp_queue_v1', KEY_DEV = 'amk_qp_device_v1';
  const SHEET = window.SHEET_CONFIG || {};
  let device = localStorage.getItem(KEY_DEV);
  if (!device) { device = 'D-' + uid().toUpperCase(); try { localStorage.setItem(KEY_DEV, device); } catch (e) {} }
  function record(action) {
    if (!SHEET.url) return;
    try {
      const t = totals(), p = PAD[q.pad];
      const items = q.rows.filter(isUsed).map(r => { const c = calc(r); return { name: r.name, desc: r.desc, custom: !!r.custom, cov: c.cov, perkg: c.perkg, mat: c.mat, lab: c.lab, aps: c.aps, qty: c.qty, unit: r.unit === 'kg' ? 'kg' : 'sq ft', amt: c.amt }; });
      const job = {
        key: SHEET.key || '', action, at: new Date().toISOString(), device, ua: navigator.userAgent.slice(0, 160),
        quote: { id: q.id, no: q.no, pad: p.title, date: q.date, coordName: q.coordName, coordPhone: q.coordPhone,
          mode: q.mode === 'applicator' ? 'Applicator' : 'Amitek', applicator: q.mode === 'applicator' && appOf() ? (({ firm, person, phone, email, gstin, address }) => ({ firm, person, phone, email, gstin, address }))(appOf()) : null,
          client: q.client, otherDesc: q.otherDesc, otherAmt: num(q.otherAmt), gst: t.gst, gross: t.gross, discount: t.disc, discountNote: t.disc ? t.discLabel : '', sub: t.sub, tax: t.tax, total: t.total,
          delivery: q.delivery, remarks: q.remarks, sketch: q.sketch, items }
      };
      const queue = load(KEY_QUEUE, []); queue.push(job);
      try { localStorage.setItem(KEY_QUEUE, JSON.stringify(queue.slice(-300))); } catch (e) {}
      flush();
    } catch (e) { /* never block the salesperson */ }
  }
  let flushing = false;
  async function flush() {
    if (!SHEET.url || flushing || !navigator.onLine) return;
    flushing = true;
    try {
      let queue = load(KEY_QUEUE, []);
      while (queue.length) {
        // text/plain keeps this a "simple" request, which Google Apps Script accepts from any site.
        await fetch(SHEET.url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(queue[0]) });
        queue = load(KEY_QUEUE, []); queue.shift();
        try { localStorage.setItem(KEY_QUEUE, JSON.stringify(queue)); } catch (e) {}
      }
    } catch (e) { /* offline or blocked: try again later */ }
    finally { flushing = false; }
  }
  window.addEventListener('online', flush);
  setInterval(flush, 60000);

  /* ---------- start ---------- */
  const draft = load(KEY_DRAFT, null);
  if (draft && draft.pad && PAD[draft.pad]) { q = migrate(draft); dirty = !quotes.some(x => x.id === q.id && x.updated === q.updated); }
  else q = newQuote('designer');
  loadIntoScreen();
  flush();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fit());
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
