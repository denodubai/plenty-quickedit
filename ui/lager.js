/* Keycoon – Reiter „Lagerbestand“ (v0.7.4, 14.12.2026)
   Eine Seite für den Überblick: je Artikel Bestand, Verkäufe (dieser / letzter / vorletzter Monat, aus den
   Warenausgängen des Lagers), Zulauf (offene Plenty-Nachbestellungen, Auftragstyp 12) und Reichweite.
   Aktionen: Zulauf erfassen (auch ganze Container), „Rein damit“ (Wareneingang Grund 101, EK optional in den Artikel),
   Bestand korrigieren (Grund 301), Lagerbestandsdatei (CSV, EK aus dem Artikel – kein Durchschnitts-EK).
   Pakete/Sets zählen nicht (Bestand ergibt sich aus den Einzelartikeln). Nichts wird gelöscht. */
(async () => {
  if (window.__QE) { window.__QE.remove(); }
  let TOKEN = null; try { TOKEN = localStorage.accessToken; } catch (e) {}
  if (!TOKEN) { try { TOKEN = window.parent.localStorage.accessToken; } catch (e) {} }
  if (!TOKEN) { try { TOKEN = window.top.localStorage.accessToken; } catch (e) {} }
  if (!TOKEN) { alert('Keycoon: Bitte zuerst in Plenty einloggen.'); return; }
  const H = { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' };
  // Plenty erneuert den Login-Token regelmäßig → immer den aktuellen nehmen (sonst „401 Unauthenticated“)
  const readTok = () => { for (const w of [window, window.parent, window.top]) { try { const t = w.localStorage.accessToken; if (t) return t; } catch (e) {} } return null; };
  const syncTok = () => { const t = readTok(); if (t && t !== TOKEN) { TOKEN = t; H.Authorization = 'Bearer ' + t; } return TOKEN; };
  setInterval(syncTok, 60000);
  const api = async (url, opt = {}) => {
    syncTok();
    let r = await fetch(url, { headers: H, ...opt });
    if (r.status === 401) { const old = TOKEN; syncTok(); if (TOKEN !== old) r = await fetch(url, { headers: H, ...opt }); }
    const t = await r.text(); let j; try { j = t ? JSON.parse(t) : {}; } catch (e) { j = { raw: t }; }
    if (!r.ok) { const ve = j.validation_errors || (j.error && j.error.validation_errors); throw new Error(r.status + ' ' + ((j.error && j.error.message) || j.message || '') + (ve ? ' → ' + JSON.stringify(ve) : '')); }
    return j;
  };
  const arr = x => Array.isArray(x) ? x : Array.isArray(x && x.entries) ? x.entries : Object.values(x || {});
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const eur = n => (Number(n) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const int = n => (Number(n) || 0).toLocaleString('de-DE');
  const pad = n => String(n).padStart(2, '0');
  const w3c = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00+01:00`;
  const deDate = s => s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '–';
  const WAREHOUSE = 102, PLENTY_ID = 67841, TAG = 'ZULAUF-EINGANG';
  const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

  const root = document.createElement('div'); window.__QE = root;
  root.innerHTML = `
<style>
#kl{position:fixed;inset:0;z-index:2147483000;background:#f4f6f8;font:13px/1.35 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2a33;display:flex;flex-direction:column}
#kl nav.top{display:flex;gap:4px;padding:6px 12px 0;background:#102a36}
#kl nav.top a{color:#cfe0e8;text-decoration:none;padding:7px 18px;border-radius:6px 6px 0 0;font-weight:600;background:#1b3340}
#kl nav.top a:hover{background:#24475a;color:#fff}
#kl nav.top a.on{background:#173f52;color:#fff;box-shadow:inset 0 3px 0 #2e9a6b}
#kl .bar{background:#173f52;color:#fff;padding:10px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#kl .bar input,#kl .bar select{padding:7px 8px;border:0;border-radius:5px;font:inherit;font-size:14px}
#kl button{padding:7px 13px;border:0;border-radius:5px;background:#2e7d9a;color:#fff;cursor:pointer;font:inherit;font-weight:600}
#kl button.ok{background:#2e9a6b}#kl button.sec{background:#45606d}#kl button.warn{background:#d68a00}#kl button.del{background:#8a3b3b}#kl button.sm{padding:3px 8px;font-size:12px}
#kl button:disabled{opacity:.45}
#kl a.dl{padding:7px 13px;border-radius:5px;background:#2e7d9a;color:#fff;text-decoration:none;font-weight:600}
#kl .wrap{flex:1;overflow:auto;padding:12px}
#kl .card{background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.12);padding:12px 14px;margin-bottom:14px}
#kl h2{margin:0 0 8px;font-size:16px}
#kl label{display:block;font-size:11px;color:#4b6470;margin:4px 0 2px}
#kl .card input,#kl .card select,#kl .modal input,#kl .modal select{box-sizing:border-box;padding:7px 8px;border:1px solid #b9c4ca;border-radius:5px;font:inherit;font-size:13px;background:#fff;width:100%}
#kl .row{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}#kl .row>div{flex:1;min-width:140px}
#kl table{border-collapse:collapse;width:100%;background:#fff}
#kl th{background:#dfe6ea;text-align:left;padding:12px 8px;font-size:14px;white-space:nowrap;position:sticky;top:0;z-index:1;cursor:pointer}
#kl tr.grp td{background:#173f52;color:#fff;font-weight:700;font-size:14px;padding:8px}
#kl td{padding:5px 6px;border-bottom:1px solid #e6ebee;vertical-align:middle}
#kl td.r,#kl th.r{text-align:right;white-space:nowrap}
#kl tr.low td{background:#fde2e2}#kl tr.mid td{background:#fff3d6}#kl tr.pk td{color:#999}
#kl .zl{display:inline-block;background:#e3f1ff;color:#174a7a;border-radius:4px;padding:1px 6px;font-weight:700;cursor:pointer;white-space:nowrap}
#kl .zl.late{background:#c00000;color:#fff}
#kl .ekc{cursor:pointer;border-bottom:1px dashed #9ab}#kl .ekc:hover{color:#2e7d9a}
#kl .zd{font-size:11px;color:#4b6470;margin-top:2px}#kl .zd.late{color:#c00000;font-weight:700}
#kl .chip{display:inline-block;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:700}
#kl .rw{font-weight:700}#kl .rw.low{color:#c00000}#kl .rw.mid{color:#b06a00}#kl .rw.ok{color:#1f7a4d}
#kl .hits{border:1px solid #d5dde1;border-radius:5px;max-height:240px;overflow:auto;background:#fff;position:absolute;left:0;right:0;z-index:5}
#kl .hit{padding:6px 9px;border-bottom:1px solid #eef2f4;cursor:pointer}#kl .hit:hover{background:#eef6fa}
#kl .muted{color:#6a7f89}#kl .msg{font-weight:600;margin-top:8px}#kl .err{color:#c00000}#kl .good{color:#1f7a4d}
#kl .modal{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:30}
#kl .modal .box{background:#fff;border-radius:10px;width:min(640px,94vw);max-height:90vh;overflow:auto;padding:16px 20px;box-shadow:0 8px 30px rgba(0,0,0,.3)}
#kl .sum{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px}#kl .sum div{background:#fff;border-radius:8px;padding:8px 14px;box-shadow:0 1px 3px rgba(0,0,0,.12)}#kl .sum b{display:block;font-size:18px}
#kl .tip{position:fixed;background:#102a36;color:#fff;padding:8px 10px;border-radius:6px;font-size:12px;z-index:40;pointer-events:none;max-width:380px;box-shadow:0 4px 14px rgba(0,0,0,.3)}
</style>
<div id="kl">
 <nav class="top"><a href="index.html?tab=p">Preise</a><a href="index.html?tab=c">Eigenschaften</a><a href="index.html?tab=o">Offene Aufträge</a><a href="index.html?tab=s">Auftragssuche</a><a href="index.html?tab=n">Neuer Auftrag</a><a class="on" href="index.html?tab=l">Lagerbestand</a></nav>
 <div class="bar">
  <select id="l-mode" style="font-weight:700"><option value="opt">⭐ Optimierte Ansicht</option><option value="all">Alles anzeigen (alle Artikel aus Plenty)</option></select>
  <input id="l-q" placeholder="Suche: Artikel-Nr., Name, EAN …" style="width:280px">
  <select id="l-f"><option value="">Alle mit Bestand / Zulauf</option><option value="low">Nachbestellen (Reichweite &lt; 2 Monate)</option><option value="zl">Nur mit Zulauf</option><option value="neg">Negativer Bestand</option></select>
  <button class="ok" id="l-new">🚚 Zulauf erfassen</button>
  <button class="sec" id="l-reload">⟳ Neu laden</button><button class="sec" id="l-grp" title="Nach Produktgruppen und Größe sortieren">☰ Gruppen</button>
  <button class="warn" id="l-save" title="Aktuellen Stand in Plenty ablegen (mit Datum und Uhrzeit)">💾 Stand speichern</button><button id="l-file">📄 Datei jetzt herunterladen</button><span id="l-dl"></span>
  <span id="l-info" style="color:#cfe0e8"></span>
 </div>
 <div class="wrap">
  <div class="card" id="z-form" style="display:none">
   <h2>🚚 Zulauf erfassen – Bestellung / Container</h2>
   <div class="row">
    <div><label>Lieferant *</label><select id="f-sup"></select></div>
    <div style="max-width:180px"><label>Erwartet am *</label><input id="f-date" type="date"></div>
    <div><label>Notiz (z. B. Container-Nr., Bestell-Nr. beim Lieferanten)</label><input id="f-note"></div>
   </div>
   <div style="position:relative;max-width:620px;margin-top:10px"><label>Artikel hinzufügen</label><input id="f-q" placeholder="Artikel-Nr., Name oder EAN …"><div class="hits" id="f-hits" style="display:none"></div></div>
   <table style="margin-top:8px"><thead><tr><th>Artikel-Nr.</th><th>Name</th><th class="r" style="width:110px">Menge</th><th class="r" style="width:120px">EK netto / Stück</th><th class="r">Bestand jetzt</th><th></th></tr></thead><tbody id="f-pos"></tbody></table>
   <div class="row" style="margin-top:10px"><button class="ok" id="f-save">💾 Zulauf speichern</button><button class="sec" id="f-cancel">Abbrechen</button></div>
   <div class="msg" id="f-msg"></div>
  </div>
  <div class="card" id="s-card"><div style="display:flex;align-items:center;gap:10px;cursor:pointer" id="s-head"><h2 style="margin:0">📁 Gespeicherte Lagerbestände</h2><span class="muted" id="s-cnt"></span><span class="muted" style="margin-left:auto" id="s-tog">▼ anzeigen</span></div><div id="s-list" style="display:none;margin-top:10px"></div></div>
  <div class="sum" id="l-sum"></div>
  <div class="card" style="padding:0"><div id="l-list" style="padding:12px" class="muted">lade Bestand, Verkäufe und Zulauf …</div></div>
 </div>
</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const tip = document.createElement('div'); tip.className = 'tip'; tip.style.display = 'none'; $('#kl').appendChild(tip);

  async function pages(url, per = 250) {
    const f = await api(url + `&itemsPerPage=${per}&page=1`);
    const out = [f]; const ps = []; for (let p = 2; p <= (f.lastPageNumber || 1); p++) ps.push(p);
    for (let i = 0; i < ps.length; i += 6) out.push(...await Promise.all(ps.slice(i, i + 6).map(p => api(url + `&itemsPerPage=${per}&page=${p}`))));
    return out.flatMap(j => j.entries || []);
  }

  /* ---------- Lieferanten ---------- */
  let SUP = [];
  try {
    const j = await api('/rest/accounts/contacts?typeId=4&itemsPerPage=100&with=accounts');
    SUP = (j.entries || []).map(c => ({ id: c.id, name: ((c.accounts || []).map(a => a.companyName).filter(Boolean)[0] || [c.firstName, c.lastName].filter(Boolean).join(' ') || 'Lieferant ' + c.id).trim() })).sort((a, b) => a.name.localeCompare(b.name));
  } catch (e) {}
  $('#f-sup').innerHTML = '<option value="">– bitte wählen –</option>' + SUP.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  const supName = id => (SUP.find(s => s.id == id) || {}).name || ('Kontakt ' + id);

  /* ---------- Daten laden ---------- */
  let ROWS = [], ZL = {}, SORT = { k: 'grp', d: 1 };
  const now = new Date();
  const M = [0, 1, 2].map(k => { const a = new Date(now.getFullYear(), now.getMonth() - k, 1); return { y: a.getFullYear(), m: a.getMonth(), label: k === 0 ? 'Akt. Monat' : MON[a.getMonth()] }; });
  async function load() {
    $('#l-list').innerHTML = 'lade Bestand, Verkäufe und Zulauf …'; $('#l-info').textContent = '';
    try {
      const from = new Date(M[2].y, M[2].m, 1);
      const [stock, vars, items, moves, zl] = await Promise.all([
        pages(`/rest/stockmanagement/stock?warehouseId=${WAREHOUSE}`),
        pages('/rest/items/variations?with=variationBarcodes'),
        pages('/rest/items?lang=de'),
        pages(`/rest/stockmanagement/warehouses/${WAREHOUSE}/stock/movements?createdAtFrom=${encodeURIComponent(w3c(from))}`, 250),
        loadZulauf(),
      ]);
      ZL = zl;
      const V = {}; vars.forEach(v => V[v.id] = v); const I = {}; items.forEach(i => I[i.id] = i);
      const iname = id => { const it = I[id]; if (!it) return ''; const t = (it.texts || []).find(x => x.lang === 'de') || (it.texts || [])[0]; return t ? t.name1 : ''; };
      // Verkäufe = Warenausgänge (Grund 201) je Monat
      const sold = {};
      moves.forEach(mv => { if (Number(mv.reason) !== 201) return; const d = new Date(mv.createdAt); const k = M.findIndex(x => x.y === d.getFullYear() && x.m === d.getMonth()); if (k < 0) return; (sold[mv.variationId] = sold[mv.variationId] || [0, 0, 0])[k] += -Number(mv.quantity) || 0; });
      const S = {}; stock.forEach(s => S[s.variationId] = s);
      const ids = new Set([...stock.map(s => s.variationId), ...Object.keys(ZL).map(Number), ...vars.map(v => v.id)]);
      const dayFrac = now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      ROWS = [...ids].map(id => {
        const v = V[id] || {}, s = S[id] || {};
        const sl = sold[id] || [0, 0, 0], z = ZL[id] || [];
        const zq = z.reduce((a, x) => a + x.rest, 0);
        // Ø pro Monat aus den letzten beiden vollen Monaten (falls leer: aktueller Monat hochgerechnet)
        const avg = (sl[1] + sl[2]) > 0 ? (sl[1] + sl[2]) / 2 : (dayFrac > 0.2 ? sl[0] / dayFrac : 0);
        const net = Number(s.stockNet) || 0;
        return { vid: id, known: !!v.id, itemId: v.itemId || s.itemId, nr: v.number || '', name: (v.name || iname(v.itemId || s.itemId) || '').trim(), ean: ((v.variationBarcodes || []).find(b => b.code) || {}).code || '',
          phys: Number(s.stockPhysical) || 0, res: Number(s.reservedStock) || 0, net, ek: Number(v.purchasePrice) || 0, pk: v.bundleType === 'bundle', aktiv: !!v.isActive,
          sold: sl, avg, zl: z, zq, rw: avg > 0 ? net / avg : null, rwZ: avg > 0 ? (net + zq) / avg : null };
      });
      render();
      $('#l-info').textContent = `Stand ${pad(now.getDate())}.${pad(now.getMonth() + 1)}. ${pad(now.getHours())}:${pad(now.getMinutes())} · Verkäufe = Warenausgänge Lager ${WAREHOUSE}`;
    } catch (e) { $('#l-list').innerHTML = '<span class="err">✖ ' + esc(e.message) + '</span>'; }
  }
  // offene Nachbestellungen → { variationId: [ {orderId,itemId,rest,qty,got,exp,sup,ek} ] }
  async function loadZulauf() {
    const all = [];
    for (let page = 1; ; page++) { const j = await api(`/rest/orders?orderType=12&itemsPerPage=100&page=${page}&with[]=orderItems.amounts&with[]=dates&with[]=relations`); all.push(...(j.entries || [])); if (j.isLastPage || !(j.entries || []).length) break; }
    const open = all.filter(o => o.typeId === 12 && !(o.dates || []).some(d => d.typeId == 17));
    const got = {};
    await Promise.all(open.map(async o => { try { arr(await api('/rest/comments/order/' + o.id)).forEach(x => { const m = new RegExp(TAG + ' item=(\\d+) qty=(-?[\\d.]+)').exec(x.text || ''); if (m) got[m[1]] = (got[m[1]] || 0) + Number(m[2]); }); } catch (e) {} }));
    const out = {};
    open.forEach(o => {
      const exp = ((o.dates || []).find(d => d.typeId == 11) || {}).date || '';
      const sup = ((o.relations || []).find(r => r.referenceType === 'contact' && r.relation === 'sender') || {}).referenceId;
      (o.orderItems || []).filter(i => i.typeId === 1 && i.itemVariationId).forEach(i => {
        const rest = (Number(i.quantity) || 0) - (got[i.id] || 0); if (rest <= 0) return;
        (out[i.itemVariationId] = out[i.itemVariationId] || []).push({ orderId: o.id, itemId: i.id, rest, qty: Number(i.quantity), got: got[i.id] || 0, exp, sup, ek: Number(((i.amounts || [])[0] || {}).priceOriginalGross) || 0, name: i.orderItemName });
      });
    });
    Object.values(out).forEach(l => l.sort((a, b) => (a.exp || '9').localeCompare(b.exp || '9')));
    return out;
  }
  // Gruppen für die Ansicht (Reihenfolge = Wichtigkeit), innerhalb nach Größe aufsteigend
  const GROUPS = [
    ['FireMat Silk Edition', n => /silk edition/i.test(n) && !/silk-a|greensilk|schreibtisch/i.test(n)],
    ['FireMat Silk-A Edition', n => /silk-a edition/i.test(n) && !/schreibtisch/i.test(n)],
    ['FireMat Gold Edition', n => /gold edition/i.test(n) && !/schreibtisch/i.test(n)],
    ['FireMat GreenSilk Edition', n => /greensilk edition/i.test(n) && !/schreibtisch/i.test(n)],
    ['FireMat Black Edition', n => /black edition/i.test(n)],
    ['FireMat Schreibtischunterlagen', n => /schreibtisch/i.test(n)],
    ['Dokumententaschen & Taschen', n => /tasche|koffer|rucksack|travelbag|keyless|organizer/i.test(n) && !/verbandtasche|luftpolster|schutztasche - schwarz/i.test(n)],
    ['Schilder', n => /schild|rettungs|brandschutz|notaus|defibrillator|fahrbarer feuerlöscher/i.test(n)],
    ['Filament ABS / ABS+', n => /\babs\+?\b/i.test(n) && /filament/i.test(n)],
    ['Filament PLA', n => /\bpla\b/i.test(n) && !/silk|pla\+/i.test(n) && /filament/i.test(n)],
    ['Filament PLA+', n => /pla\+/i.test(n)],
    ['Filament Silk PLA', n => /silk/i.test(n) && /pla/i.test(n)],
    ['Filament PETG', n => /petg/i.test(n)],
    ['Filament TPU / ASA / Sonstige', n => /tpu|asa|filament/i.test(n)],
    ['Erste Hilfe & Sicherheit', n => /erste.hilfe|verband|warnweste|warndreieck|feuerlöschdecke|rauchwarn|hitzemelder|schlüsseltresor|handschuhe/i.test(n)],
    ['Küche & Grill', n => /gas kochfeld|grillmatte/i.test(n)],
  ];
  const grpOf = r => { const i = GROUPS.findIndex(g => g[1](r.name)); return i < 0 ? GROUPS.length : i; };
  const size = n => { const m = /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i.exec(n || ''); return m ? num(m[1]) * num(m[2]) : (/rolle|50\s*m\b/i.test(n) ? 1e7 : 1e6); };
  const isSet = n => /set|paket|\d+er\b/i.test(n || '');
  // gleiches Produkt in anderer Größe → gleicher Grundname (Größe und Satzzeichen raus)
  const base = n => String(n || '').toLowerCase().replace(/\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?)?\s*(cm|mm)?/g, ' ').replace(/\b[a-z]\d{3}\b/g, ' ').replace(/[-–,.()\/]+/g, ' ').replace(/\s+/g, ' ').trim();
  // NUR aus der optimierten Ansicht raus (Datei rechnet alles mit): Silk/Silk-A Zuschnitte (nur die 50-m-Rollen bleiben), Netzteile, Dirndl-Bluse, Trachten-Badehose
  const outAll = r => { const n = r.name || ''; return (/silk(-a)? edition/i.test(n) && !/greensilk/i.test(n) && !/rolle|50\s*m\b/i.test(n)) || /netzteil|dirndl|badehose/i.test(n); };
  // nur in der Ansicht ausgeblendet (Datei rechnet sie mit)
  // in der optimierten Ansicht ausgeblendet (Wunsch 15.12.) – Datei rechnet sie mit
  const HIDE_NR = new Set(["105647", "104302", "105407", "13786", "105577", "105570", "FM-780", "15103", "14157", "105372", "13769", "13766", "105508", "105053", "105475", "105033", "105375", "105429", "105427", "105381", "105379", "105378", "105385", "105423", "105424", "14183", "14302", "15104", "105496", "104305", "18684", "105497", "105679", "14106", "105037", "105476", "105421", "105498"]);
  const isRoll = r => /firemat/i.test(r.name || '') && /rolle|50\s*m\b/i.test(r.name || '');
  const hideView = r => HIDE_NR.has(String(r.nr)) || !isRoll(r) && /frohsinn|musicman|\bMA\b silikon|MA schutztasche|luftpolster|gold edition|greensilk edition|schreibtisch/i.test(r.name);
  // Standard: nur aktive Artikel, keine Baumarkt-Artikel (NEW-…), keine gelöschten Varianten
  const baumarkt = r => /^NEW-/i.test(r.nr || '') && !/firemat/i.test(r.name || '');
  const keep = r => r.known && r.aktiv && !baumarkt(r);
  const late = e => e && e.slice(0, 10) < new Date().toISOString().slice(0, 10);
  const rwCls = r => r.rw == null ? '' : r.rw < 1 ? 'low' : r.rw < 2 ? 'mid' : 'ok';
  const rwTxt = x => x == null ? '–' : x >= 24 ? '> 2 J.' : x.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mon.';

  function render() {
    const q = $('#l-q').value.trim().toLowerCase(), f = $('#l-f').value;
    const list = ROWS.filter(r => {
      if (q && ![r.nr, r.name, r.ean].join(' ').toLowerCase().includes(q)) return false;
      if ($('#l-mode').value !== 'all' && !(isRoll(r) && r.known) && (r.pk || !keep(r) || hideView(r) || outAll(r))) return false;
      if (f === '' && isRoll(r)) return true;
      if (f === '') return $('#l-mode').value === 'all' ? true : (r.phys || r.net || r.zq || r.sold.some(x => x));
      if (f === 'low') return r.avg > 0 && (r.rwZ ?? 99) < 2;
      if (f === 'zl') return r.zq > 0;
      if (f === 'neg') return r.phys < 0 || r.net < 0;
      return true;
    });
    const kf = { nr: r => r.nr, name: r => r.name.toLowerCase(), net: r => r.net, s0: r => r.sold[0], s1: r => r.sold[1], s2: r => r.sold[2], avg: r => r.avg, zq: r => r.zq, rw: r => r.rw ?? 1e9, wert: r => r.phys * r.ek, ek: r => r.ek };
    const grouped = SORT.k === 'grp';
    if (grouped) { const g0 = r => grpOf(r) < 5; // FireMat-Unterlagen: nach Größe; sonst Produkt für Produkt, darin nach Größe
      list.sort((a, b) => grpOf(a) - grpOf(b) || (isSet(a.name) - isSet(b.name)) || (g0(a) ? 0 : base(a.name).localeCompare(base(b.name), 'de')) || size(a.name) - size(b.name) || a.name.localeCompare(b.name, 'de', { numeric: true })); }
    else { const g = kf[SORT.k] || kf.rw; list.sort((a, b) => { const x = g(a), y = g(b); return (x < y ? -1 : x > y ? 1 : 0) * SORT.d; }); }
    const echt = ROWS.filter(r => !r.pk && keep(r) && !outAll(r) && !hideView(r));
    const voll = ROWS.filter(r => !r.pk && keep(r)); // wie Lagerbestandsdatei
    $('#l-sum').innerHTML = `<div title="wie Lagerbestandsdatei: alle aktiven Artikel ohne NEW-">Stück im Lager<b>${int(voll.reduce((a, r) => a + r.phys, 0))}</b></div><div title="wie Lagerbestandsdatei">Warenwert (EK Artikel)<b>${eur(voll.reduce((a, r) => a + r.phys * r.ek, 0))}</b></div><div>Unterwegs<b>${int(echt.reduce((a, r) => a + r.zq, 0))} Stück</b></div><div>Nachbestellen<b style="color:#c00000">${echt.filter(r => r.avg > 0 && (r.rwZ ?? 99) < 2).length} Artikel</b></div><div>Negativ<b>${echt.filter(r => r.phys < 0 || r.net < 0).length}</b></div>`;
    const th = (k, t, c = '') => `<th class="${c}" data-k="${k}">${t}${SORT.k === k ? (SORT.d > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    $('#l-list').innerHTML = list.length ? `<table><thead><tr>${th('nr', 'Artikel-Nr.')}${th('name', 'Name')}${th('net', 'Bestand', 'r')}${th('zq', 'Zulauf', 'r')}${th('s0', M[0].label, 'r')}${th('s1', M[1].label, 'r')}${th('s2', M[2].label, 'r')}${th('avg', 'Ø / Monat', 'r')}${th('rw', 'Reichweite', 'r')}${th('ek', 'EK netto', 'r')}${th('wert', 'Warenwert', 'r')}<th></th></tr></thead><tbody>${list.slice(0, 800).map((r, i, a) => {
      const gh = grouped && (i === 0 || grpOf(a[i - 1]) !== grpOf(r)) ? `<tr class="grp"><td colspan="12">${esc((GROUPS[grpOf(r)] || ['Sonstige Artikel'])[0])}</td></tr>` : '';
      const c = rwCls(r);
      const zl = r.zq ? `<span class="zl${r.zl.some(x => late(x.exp)) ? ' late' : ''}" data-vid="${r.vid}">${int(r.zq)}</span><div class="zd${r.zl.some(x => late(x.exp)) ? ' late' : ''}">${deDate(r.zl[0].exp).slice(0, 6)}${r.zl.length > 1 ? ' +' + (r.zl.length - 1) : ''}</div>` : '';
      return gh + `<tr class="${r.pk ? 'pk' : r.phys < 0 || r.net < 0 || c === 'low' ? 'low' : c === 'mid' ? 'mid' : ''}" data-vid="${r.vid}">
        <td><b>${esc(r.nr)}</b>${r.aktiv ? '' : ' <span class="chip" style="background:#eee">inaktiv</span>'}${r.pk ? ' <span class="chip" style="background:#eee">Paket</span>' : ''}</td><td>${esc(r.name)}</td>
        <td class="r" title="physisch ${int(r.phys)} · reserviert ${int(r.res)}"><b>${int(r.net)}</b>${r.res ? `<div class="muted" style="font-size:11px">phys. ${int(r.phys)}</div>` : ''}</td>
        <td class="r">${zl}</td>
        <td class="r">${int(r.sold[0])}</td><td class="r">${int(r.sold[1])}</td><td class="r">${int(r.sold[2])}</td><td class="r">${r.avg ? int(Math.round(r.avg)) : '–'}</td>
        <td class="r"><span class="rw ${c}" title="Bestand ÷ Ø-Verkauf pro Monat">${rwTxt(r.rw)}</span>${r.zq ? `<div class="zd" title="(Bestand + Zulauf) ÷ Ø-Verkauf">mit Zulauf ${rwTxt(r.rwZ)}</div>` : ''}</td>
        <td class="r"><span class="ekc" title="Klicken zum Ändern (Einkaufspreis im Artikel)">${eur(r.ek)}</span></td>
        <td class="r">${r.pk ? '–' : eur(r.phys * r.ek)}</td>
        <td style="white-space:nowrap">${r.zq ? '<button class="ok sm" data-a="in" title="Ware ist gekommen – einbuchen">📥 Einbuchen</button> ' : ''}${r.pk ? '' : '<button class="sm" data-a="zl" title="Zulauf für diesen Artikel erfassen">🚚＋</button> <button class="sec sm" data-a="kor" title="Bestand korrigieren">✎</button>'}</td></tr>`;
    }).join('')}</tbody></table>${list.length > 800 ? '<div class="muted" style="padding:8px">… nur die ersten 800 – bitte suchen/filtern.</div>' : ''}` : '<div class="muted">Keine Artikel für diesen Filter.</div>';
    $('#l-list').querySelectorAll('th[data-k]').forEach(t => t.onclick = () => { SORT = { k: t.dataset.k, d: SORT.k === t.dataset.k ? -SORT.d : 1 }; render(); });
    $('#l-list').querySelectorAll('.zl').forEach(z => {
      z.onclick = () => { tip.style.display = 'none'; pickIn(ROWS.find(x => x.vid == z.dataset.vid)); };
      z.onmouseenter = () => { const l = ZL[z.dataset.vid] || []; tip.innerHTML = l.map(x => `<div><b>${int(x.rest)} Stück</b> · erwartet ${deDate(x.exp)}${late(x.exp) ? ' <b style="color:#ff8080">überfällig</b>' : ''}<br><span style="opacity:.8">${esc(supName(x.sup))} · Nachbestellung ${x.orderId}${x.got ? ' · ' + int(x.got) + ' schon da' : ''}</span></div>`).join('<hr style="border:0;border-top:1px solid #345">'); tip.style.display = ''; };
      z.onmousemove = e => { tip.style.left = Math.min(e.clientX + 14, innerWidth - 400) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; };
      z.onmouseleave = () => tip.style.display = 'none';
    });
    $('#l-list').querySelectorAll('.ekc').forEach(e => e.onclick = () => editEk(ROWS.find(x => x.vid == e.closest('tr').dataset.vid)));
    $('#l-list').querySelectorAll('button[data-a]').forEach(b => b.onclick = () => { const r = ROWS.find(x => x.vid == b.closest('tr').dataset.vid); ({ in: () => pickIn(r), zl: () => quickZulauf(r), kor: () => correct(r) })[b.dataset.a](); });
  }
  $('#l-q').oninput = () => render();
  $('#l-f').onchange = () => render();
  $('#l-mode').onchange = () => render();
  $('#l-reload').onclick = load;
  $('#l-grp').onclick = () => { SORT = { k: 'grp', d: 1 }; render(); };

  /* ---------- Helfer ---------- */
  let ME = null; const me = async () => ME || (ME = await api('/rest/users/me'));
  const comment = async (orderId, text) => api('/rest/comments', { method: 'POST', body: JSON.stringify({ referenceType: 'order', referenceValue: orderId, text, isVisibleForContact: false, userId: (await me()).id }) });
  async function closeIfDone(orderId) {
    const got = {};
    arr(await api('/rest/comments/order/' + orderId)).forEach(x => { const m = new RegExp(TAG + ' item=(\\d+) qty=(-?[\\d.]+)').exec(x.text || ''); if (m) got[m[1]] = (got[m[1]] || 0) + Number(m[2]); });
    const o = await api('/rest/orders/' + orderId + '?with[]=orderItems');
    const open = (o.orderItems || []).filter(i => i.typeId === 1 && i.itemVariationId && (Number(i.quantity) - (got[i.id] || 0)) > 0);
    if (!open.length) await api('/rest/orders/' + orderId, { method: 'PUT', body: JSON.stringify({ dates: [{ typeId: 17, date: w3c(new Date()) }] }) });
    return !open.length;
  }
  function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`; $('#kl').appendChild(m); m.onclick = e => { if (e.target === m) m.remove(); }; return m; }

  /* ---------- Rein damit ---------- */
  function pickIn(r) {
    const l = ZL[r.vid] || []; if (!l.length) return;
    if (l.length === 1) return bookIn(r, l[0]);
    const m = modal(`<h2 style="margin-top:0">Welcher Zulauf ist angekommen?</h2><div><b>${esc(r.nr)}</b> · ${esc(r.name)}</div><div style="margin-top:10px">${l.map((x, i) => `<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid #eee"><div style="flex:1"><b>${int(x.rest)} Stück</b> · erwartet ${deDate(x.exp)}<br><span class="muted">${esc(supName(x.sup))} · Nachbestellung ${x.orderId}</span></div><button class="ok" data-i="${i}">📥 diesen</button><button class="sec" data-d="${i}" title="Datum ändern">📅</button><button class="del" data-c="${i}" title="Zulauf abbrechen">✖</button></div>`).join('')}</div><div style="text-align:right;margin-top:12px"><button class="sec" data-x>Schließen</button></div>`);
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { m.remove(); bookIn(r, l[Number(b.dataset.i)]); });
    m.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { m.remove(); editDate(l[Number(b.dataset.d)]); });
    m.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { m.remove(); cancelLine(r, l[Number(b.dataset.c)]); });
  }
  function bookIn(r, z) {
    const m = modal(`<h2 style="margin-top:0">📥 Wareneingang buchen</h2>
      <div><b>${esc(r.nr)}</b> · ${esc(r.name)}</div>
      <div class="muted">Nachbestellung ${z.orderId} · ${esc(supName(z.sup))} · erwartet ${deDate(z.exp)} · Bestand jetzt ${int(r.net)}</div>
      <div class="row" style="margin-top:10px"><div><label>Menge, die angekommen ist</label><input id="b-qty" value="${z.rest}" style="font-size:16px;font-weight:700"></div><div><label>EK netto / Stück</label><input id="b-ek" value="${String(z.ek || r.ek).replace('.', ',')}" style="font-size:16px"></div></div>
      <label style="display:flex;gap:6px;align-items:center;margin-top:10px;font-size:13px;color:#1d2a33"><input type="checkbox" id="b-art" checked style="width:auto"> EK auch als Einkaufspreis im Artikel speichern <span class="muted">(bisher ${eur(r.ek)})</span></label>
      <div class="muted" id="b-rest" style="margin-top:6px"></div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="sec" data-x>Abbrechen</button><button class="sec" data-d title="Erwartetes Datum ändern">📅 Datum</button><button class="del" data-c title="Zulauf abbrechen">✖ Zulauf abbrechen</button><button data-ek title="Nur den EK im Zulauf speichern, nichts einbuchen">💾 Nur EK speichern</button><button class="ok" data-go style="font-size:15px">✔ Einbuchen</button></div><div class="msg" id="b-msg"></div>`);
    const upd = () => { const q = num(m.querySelector('#b-qty').value); m.querySelector('#b-rest').textContent = q < z.rest ? `Teil-Lieferung: ${int(z.rest - q)} Stück bleiben als Zulauf offen.` : q > z.rest ? `Mehr als bestellt (+${int(q - z.rest)}).` : 'Komplett angekommen – der Zulauf wird abgeschlossen.'; };
    m.querySelector('#b-qty').oninput = upd; upd();
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.querySelector('[data-d]').onclick = () => { m.remove(); editDate(z); };
    m.querySelector('[data-c]').onclick = () => { m.remove(); cancelLine(r, z); };
    m.querySelector('[data-ek]').onclick = async () => {
      const ek = num(m.querySelector('#b-ek').value); const msg = (t, c) => m.querySelector('#b-msg').innerHTML = `<span class="${c}">${t}</span>`;
      if (!(ek > 0)) return msg('EK darf nicht 0 sein.', 'err');
      m.querySelector('[data-ek]').disabled = true;
      try {
        const o = await api('/rest/orders/' + z.orderId + '?with[]=orderItems.amounts');
        const it = (o.orderItems || []).find(i => i.id === z.itemId); const am = it && (it.amounts || [])[0];
        if (!am) throw new Error('Position nicht gefunden');
        await api('/rest/orders/' + z.orderId, { method: 'PUT', body: JSON.stringify({ orderItems: [{ id: z.itemId, amounts: [{ id: am.id, isSystemCurrency: true, currency: am.currency || 'EUR', exchangeRate: 1, priceOriginalGross: +ek.toFixed(4) }] }] }) });
        if (m.querySelector('#b-art').checked && Math.abs(ek - r.ek) > 0.0001 && r.itemId) await api('/rest/items/' + r.itemId + '/variations/' + r.vid, { method: 'PUT', body: JSON.stringify({ purchasePrice: ek }) });
        const chk = await api('/rest/orders/' + z.orderId + '?with[]=orderItems.amounts');
        const nv = Number((((chk.orderItems || []).find(i => i.id === z.itemId) || {}).amounts || [])[0]?.priceOriginalGross);
        if (Math.abs(nv - ek) > 0.0001) throw new Error('Plenty hat den EK nicht übernommen (' + nv + ')');
        z.ek = ek; msg(`✔ EK ${eur(ek)} im Zulauf gespeichert${m.querySelector('#b-art').checked ? ' (auch im Artikel)' : ''} – nichts eingebucht.`, 'good');
        setTimeout(() => { m.remove(); load(); }, 1200);
      } catch (e) { msg('✖ ' + esc(e.message), 'err'); m.querySelector('[data-ek]').disabled = false; }
    };
    m.querySelector('[data-go]').onclick = async () => {
      const qty = Math.round(num(m.querySelector('#b-qty').value)), ek = num(m.querySelector('#b-ek').value);
      const msg = (t, c) => m.querySelector('#b-msg').innerHTML = `<span class="${c}">${t}</span>`;
      if (!(qty > 0)) return msg('Menge fehlt.', 'err');
      if (!(ek > 0)) return msg('EK darf nicht 0 sein.', 'err');
      if (!confirm(`${int(qty)} Stück ${r.nr} zum EK ${eur(ek)} ins Lager ${WAREHOUSE} einbuchen?`)) return;
      m.querySelector('[data-go]').disabled = true;
      try {
        msg('bucht Wareneingang …', '');
        await api(`/rest/stockmanagement/warehouses/${WAREHOUSE}/stock/bookIncomingItems`, { method: 'PUT', body: JSON.stringify({ incomingItems: [{ variationId: r.vid, reasonId: 101, currency: 'EUR', quantity: qty, purchasePrice: ek, storageLocationId: 0, deliveredAt: w3c(new Date()) }] }) });
        await comment(z.orderId, `${TAG} item=${z.itemId} qty=${qty} ek=${ek} var=${r.vid} – Wareneingang gebucht (Keycoon Lagerbestand)`);
        if (m.querySelector('#b-art').checked && Math.abs(ek - r.ek) > 0.0001 && r.itemId) await api('/rest/items/' + r.itemId + '/variations/' + r.vid, { method: 'PUT', body: JSON.stringify({ purchasePrice: ek }) });
        const closed = await closeIfDone(z.orderId);
        msg(`✔ ${int(qty)} Stück eingebucht${closed ? ' · Nachbestellung ' + z.orderId + ' abgeschlossen' : ''}.`, 'good');
        setTimeout(() => { m.remove(); load(); }, 1200);
      } catch (e) { msg('✖ ' + esc(e.message), 'err'); m.querySelector('[data-go]').disabled = false; }
    };
  }
  async function editDate(z) {
    const v = prompt(`Neues erwartetes Datum für Nachbestellung ${z.orderId} (TT.MM.JJJJ):`, deDate(z.exp));
    if (!v) return;
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(v.trim()); if (!m) return alert('Bitte als TT.MM.JJJJ eingeben.');
    try { await api('/rest/orders/' + z.orderId, { method: 'PUT', body: JSON.stringify({ dates: [{ typeId: 11, date: `${m[3]}-${pad(m[2])}-${pad(m[1])}T00:00:00+01:00` }] }) }); load(); }
    catch (e) { alert('Fehler: ' + e.message); }
  }
  async function cancelLine(r, z) {
    if (!confirm(`Zulauf ${r.nr} (${int(z.rest)} Stück, Nachbestellung ${z.orderId}) abbrechen?\nDie Ware wird NICHT eingebucht.`)) return;
    try { await comment(z.orderId, `${TAG} item=${z.itemId} qty=${z.rest} ek=0 var=${r.vid} – ABGEBROCHEN, nicht eingebucht (Keycoon Lagerbestand)`); await closeIfDone(z.orderId); load(); }
    catch (e) { alert('Fehler: ' + e.message); }
  }

  /* ---------- EK im Artikel ändern (ohne Buchung) ---------- */
  async function editEk(r) {
    if (!r || !r.itemId) return;
    const v = prompt(`Einkaufspreis netto für ${r.nr} – ${r.name}\n(aktuell ${eur(r.ek)}):`, String(r.ek).replace('.', ','));
    if (v === null) return;
    const ek = num(v);
    if (!(ek >= 0) || String(v).trim() === '') return alert('Bitte eine Zahl eingeben.');
    try {
      await api('/rest/items/' + r.itemId + '/variations/' + r.vid, { method: 'PUT', body: JSON.stringify({ purchasePrice: ek }) });
      const chk = await api('/rest/items/' + r.itemId + '/variations/' + r.vid);
      r.ek = Number(chk.purchasePrice) || 0;
      render();
    } catch (e) { alert('Fehler: ' + e.message); }
  }

  /* ---------- Bestand korrigieren (neuer Bestand absolut, Grund 301 Warenkorrektur) ---------- */
  function correct(r) {
    const m = modal(`<h2 style="margin-top:0">✎ Bestand korrigieren</h2><div><b>${esc(r.nr)}</b> · ${esc(r.name)}</div>
      <div class="muted">Physischer Bestand jetzt: <b>${int(r.phys)}</b> · reserviert ${int(r.res)}</div>
      <div class="row" style="margin-top:10px"><div><label>Neuer physischer Bestand (gezählt)</label><input id="k-q" value="${r.phys}" style="font-size:16px;font-weight:700"></div></div>
      <div class="muted" id="k-d" style="margin-top:6px"></div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="sec" data-x>Abbrechen</button><button class="warn" data-go>✔ Bestand korrigieren</button></div><div class="msg" id="k-msg"></div>`);
    const upd = () => { const d = Math.round(num(m.querySelector('#k-q').value)) - r.phys; m.querySelector('#k-d').textContent = d ? `Änderung: ${d > 0 ? '+' : ''}${int(d)} Stück (Warenkorrektur)` : 'keine Änderung'; };
    m.querySelector('#k-q').oninput = upd; upd();
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.querySelector('[data-go]').onclick = async () => {
      const q = Math.round(num(m.querySelector('#k-q').value)); const msg = (t, c) => m.querySelector('#k-msg').innerHTML = `<span class="${c}">${t}</span>`;
      if (q === r.phys) return msg('Keine Änderung.', 'err');
      if (!confirm(`Bestand von ${r.nr} von ${int(r.phys)} auf ${int(q)} setzen?`)) return;
      m.querySelector('[data-go]').disabled = true;
      try {
        await api(`/rest/stockmanagement/warehouses/${WAREHOUSE}/stock/correction`, { method: 'PUT', body: JSON.stringify({ corrections: [{ variationId: r.vid, reasonId: 301, quantity: q, storageLocationId: 0 }] }) });
        await new Promise(res => setTimeout(res, 800));
        const s = ((await api(`/rest/stockmanagement/stock?variationId=${r.vid}&warehouseId=${WAREHOUSE}`)).entries || [])[0] || {};
        if (Number(s.stockPhysical) !== q) msg(`⚠ Plenty meldet jetzt ${int(s.stockPhysical)} statt ${int(q)} – bitte in Plenty prüfen.`, 'err');
        else { msg(`✔ Bestand ist jetzt ${int(q)}.`, 'good'); setTimeout(() => { m.remove(); load(); }, 1000); }
      } catch (e) { msg('✖ ' + esc(e.message), 'err'); m.querySelector('[data-go]').disabled = false; }
    };
  }

  /* ---------- Zulauf erfassen ---------- */
  // hinterlegter Lieferant + Lieferanten-EK der Variante
  async function supOf(r) {
    try { const l = await api(`/rest/items/${r.itemId}/variations/${r.vid}/variation_suppliers`); const x = arr(l)[0]; return x ? { id: x.supplierId, ek: Number(x.purchasePrice) || 0 } : null; } catch (e) { return null; }
  }
  async function quickZulauf(r) {
    const sp = await supOf(r);
    const d = new Date(); d.setDate(d.getDate() + 45);
    const m = modal(`<h2 style="margin-top:0">Zulauf erfassen</h2><div><b>${esc(r.nr)}</b> · ${esc(r.name)}</div><div class="muted">Bestand jetzt ${int(r.net)}${r.zq ? ' · schon unterwegs ' + int(r.zq) : ''}${r.avg ? ' · Ø ' + int(Math.round(r.avg)) + ' / Monat' : ''}</div>
      <div class="row" style="margin-top:10px"><div><label>Menge *</label><input id="q-qty" style="font-size:16px;font-weight:700" placeholder="z. B. 2000"></div><div><label>EK netto / Stück *</label><input id="q-ek" value="${String((sp && sp.ek) || r.ek || '').replace('.', ',')}"></div><div><label>Erwartet am *</label><input id="q-date" type="date" value="${d.toISOString().slice(0, 10)}"></div></div>
      <div class="row"><div><label>Lieferant *</label><select id="q-sup">${'<option value="">– bitte wählen –</option>' + SUP.map(x => `<option value="${x.id}"${sp && sp.id == x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div><label>Notiz (Container-Nr. …)</label><input id="q-note"></div></div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="sec" data-x>Abbrechen</button><button class="ok" data-go style="font-size:15px">💾 Zulauf speichern</button></div><div class="msg" id="q-msg"></div>`);
    m.querySelector('#q-qty').focus();
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.querySelector('[data-go]').onclick = async () => {
      const msg = (t, c) => m.querySelector('#q-msg').innerHTML = `<span class="${c}">${t}</span>`;
      const qty = Math.round(num(m.querySelector('#q-qty').value)), ek = num(m.querySelector('#q-ek').value), sup = Number(m.querySelector('#q-sup').value), date = m.querySelector('#q-date').value;
      const errs = []; if (!(qty > 0)) errs.push('Menge'); if (!(ek > 0)) errs.push('EK'); if (!sup) errs.push('Lieferant'); if (!date) errs.push('Datum');
      if (errs.length) return msg('✖ fehlt: ' + errs.join(', '), 'err');
      m.querySelector('[data-go]').disabled = true;
      try { const id = await saveReorder(sup, date, [{ vid: r.vid, name: r.name, qty, ek }], m.querySelector('#q-note').value.trim()); msg(`✔ gespeichert (Nachbestellung ${id}).`, 'good'); setTimeout(() => { m.remove(); load(); }, 1000); }
      catch (e) { msg('✖ ' + esc(e.message), 'err'); m.querySelector('[data-go]').disabled = false; }
    };
  }
  async function saveReorder(sup, date, pos, note) {
    const o = await api('/rest/orders', { method: 'POST', body: JSON.stringify({
      typeId: 12, plentyId: PLENTY_ID, referrerId: 0, statusId: 3,
      relations: [{ referenceType: 'warehouse', referenceId: WAREHOUSE, relation: 'receiver' }, { referenceType: 'contact', referenceId: sup, relation: 'sender' }],
      properties: [{ typeId: 6, value: 'de' }],
      dates: [{ typeId: 11, date: date + 'T00:00:00+01:00' }, { typeId: 16, date: w3c(new Date()) }],
      orderItems: pos.map(p => ({ typeId: 1, referrerId: 0, itemVariationId: p.vid, quantity: Math.round(p.qty), orderItemName: p.name, countryVatId: 15, vatField: 0, amounts: [{ isSystemCurrency: true, currency: 'EUR', exchangeRate: 1, priceOriginalGross: +Number(p.ek).toFixed(4) }] })),
    }) });
    if (note) await comment(o.id, 'Zulauf-Notiz: ' + note);
    return o.id;
  }
  let POS = [];
  function newZulauf(r) {
    $('#z-form').style.display = ''; POS = []; $('#f-msg').innerHTML = '';
    const d = new Date(); d.setDate(d.getDate() + 45); $('#f-date').value = d.toISOString().slice(0, 10);
    if (r) POS.push({ vid: r.vid, nr: r.nr, name: r.name, qty: 0, ek: r.ek, stock: r.net });
    renderPos(); root.querySelector('.wrap').scrollTop = 0;
    (r ? $('#f-pos').querySelector('input[data-k=qty]') : $('#f-q')).focus();
  }
  $('#l-new').onclick = () => newZulauf(null);
  $('#f-cancel').onclick = () => { $('#z-form').style.display = 'none'; };
  let ft;
  $('#f-q').oninput = () => { clearTimeout(ft); ft = setTimeout(findItem, 250); };
  function findItem() {
    const q = $('#f-q').value.trim(), box = $('#f-hits');
    if (q.length < 2) { box.style.display = 'none'; return; }
    const ql = q.toLowerCase();
    const list = ROWS.filter(r => !r.pk && [r.nr, r.name, r.ean].join(' ').toLowerCase().includes(ql)).slice(0, 25);
    box.style.display = '';
    if (!list.length) { box.innerHTML = '<div class="hit muted">Nichts gefunden (Liste noch am Laden?).</div>'; return; }
    box.innerHTML = list.map(r => `<div class="hit" data-vid="${r.vid}"><b>${esc(r.nr)}</b> · ${esc(r.name)} <small class="muted">Bestand ${int(r.net)} · EK ${eur(r.ek)}</small></div>`).join('');
    box.querySelectorAll('.hit[data-vid]').forEach(h => h.onclick = () => {
      const r = ROWS.find(x => x.vid == h.dataset.vid); box.style.display = 'none'; $('#f-q').value = '';
      if (!POS.some(p => p.vid === r.vid)) POS.push({ vid: r.vid, nr: r.nr, name: r.name, qty: 0, ek: r.ek, stock: r.net });
      if (!$('#f-sup').value) supOf(r).then(sp => { if (sp && !$('#f-sup').value) { $('#f-sup').value = String(sp.id); } if (sp && sp.ek) { const p = POS.find(x => x.vid === r.vid); if (p && !p.qty) { p.ek = sp.ek; renderPos(); } } });
      renderPos(); const ins = $('#f-pos').querySelectorAll('input[data-k=qty]'); if (ins.length) ins[ins.length - 1].focus();
    });
  }
  function renderPos() {
    $('#f-pos').innerHTML = POS.length ? POS.map((p, i) => `<tr data-i="${i}"><td><b>${esc(p.nr)}</b></td><td>${esc(p.name)}</td><td class="r"><input data-k="qty" value="${p.qty || ''}" style="width:90px;text-align:right" placeholder="Menge"></td><td class="r"><input data-k="ek" value="${String(p.ek).replace('.', ',')}" style="width:100px;text-align:right"></td><td class="r">${int(p.stock)}</td><td><button class="del sm" data-rm>✖</button></td></tr>`).join('') : '<tr><td colspan="6" class="muted">Noch keine Artikel – oben suchen und anklicken.</td></tr>';
    $('#f-pos').querySelectorAll('input[data-k]').forEach(inp => inp.oninput = () => { POS[Number(inp.closest('tr').dataset.i)][inp.dataset.k] = num(inp.value); });
    $('#f-pos').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { POS.splice(Number(b.closest('tr').dataset.i), 1); renderPos(); });
  }
  $('#f-save').onclick = async () => {
    const msg = (t, c) => $('#f-msg').innerHTML = `<span class="${c}">${t}</span>`;
    const sup = Number($('#f-sup').value), date = $('#f-date').value, errs = [];
    if (!sup) errs.push('Lieferant wählen'); if (!date) errs.push('Datum fehlt'); if (!POS.length) errs.push('Keine Artikel');
    POS.forEach(p => { if (!(p.qty > 0)) errs.push(p.nr + ': Menge fehlt'); if (!(p.ek > 0)) errs.push(p.nr + ': EK fehlt'); });
    if (errs.length) return msg('✖ ' + errs.join(' · '), 'err');
    $('#f-save').disabled = true;
    try {
      msg('speichere …', '');
      const o = { id: await saveReorder(sup, date, POS, $('#f-note').value.trim()) };
      msg(`✔ Zulauf gespeichert (Nachbestellung ${o.id}, ${POS.length} Artikel).`, 'good');
      POS = []; renderPos(); $('#f-note').value = '';
      setTimeout(() => { $('#z-form').style.display = 'none'; }, 1500);
      load();
    } catch (e) { msg('✖ ' + esc(e.message), 'err'); }
    $('#f-save').disabled = false;
  };

  /* ---------- Lagerbestandsdatei (CSV für Excel) ---------- */
  const fileKeep = r => r.aktiv !== false && !baumarkt(r) && (r.nr || r.name);
  function csvBlob(rowsIn, d, art) {
    const deStamp = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} Uhr`;
    const c = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const n = v => String(Math.round((Number(v) || 0) * 100) / 100).replace('.', ',');
    const rows = rowsIn.filter(r => fileKeep(r) && (r.phys || r.res || r.net)).sort((a, b) => String(a.nr).localeCompare(String(b.nr), 'de', { numeric: true }));
    const echt = rows.filter(r => !r.pk);
    const lines = [`Lagerbestand Lager Keycoon (${WAREHOUSE});Stand ${deStamp}${art ? ' (' + art + ')' : ''};Bewertung: EK aus dem Artikel;nur aktive Artikel, ohne Baumarkt (NEW-)`, '',
      ['Artikel-Nr.', 'Artikel-ID', 'Varianten-ID', 'Name', 'EAN', 'Physischer Bestand', 'Reserviert', 'Verfügbar (netto)', 'EK netto', 'Warenwert netto', 'Zulauf', 'Hinweis'].join(';'),
      ...rows.map(r => [c(r.nr), r.itemId || '', r.vid, c(r.name), c(r.ean ? '="' + r.ean + '"' : ''), r.phys, r.res, r.net, n(r.ek), n(r.pk ? 0 : r.phys * r.ek), r.zq || '', r.pk ? 'Paket (Bestand abgeleitet, nicht im Warenwert)' : ''].join(';')),
      '', `;;;Summe (ohne Pakete);;${echt.reduce((a, r) => a + r.phys, 0)};;;;${n(echt.reduce((a, r) => a + r.phys * r.ek, 0))};;`];
    return new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  }
  const stampOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  $('#l-file').onclick = () => {
    if (!ROWS.length) return;
    const d = new Date(), fname = `Lagerbestand_${stampOf(d)}.csv`;
    $('#l-dl').innerHTML = `<a class="dl" href="${URL.createObjectURL(csvBlob(ROWS, d))}" download="${fname}">⬇ ${fname}</a>`;
  };

  /* ---------- Gespeicherte Stände (Plugin-Speicher in Plenty, privat) ---------- */
  const SNAP = '/rest/keycoon/lager/snapshots';
  const artTxt = k => /monatsende-nachgeholt/.test(k) ? 'Monatsende (nachgeholt)' : /monatsende/.test(k) ? 'Monatsende (automatisch)' : /server/.test(k) ? 'Server-Test' : 'Manuell gespeichert';
  const keyDate = k => { const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})/.exec(k); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date(); };
  async function loadSnaps() {
    try {
      const j = await api(SNAP);
      const l = j.snapshots || [];
      $('#s-cnt').textContent = l.length ? `${l.length} Stände · letzter ${keyDate(l[0].key).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : 'noch keine';
      $('#s-list').innerHTML = l.length ? `<table><thead><tr><th>Datum</th><th>Art</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td>${keyDate(x.key).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>${artTxt(x.key)}</td><td><button class="sm" data-k="${esc(x.key)}">⬇ CSV herunterladen</button></td></tr>`).join('')}</tbody></table>` : '<div class="muted">Noch nichts gespeichert. Oben „💾 Stand speichern“ klicken – am Monatsende speichert Plenty automatisch (23 Uhr).</div>';
      $('#s-list').querySelectorAll('button[data-k]').forEach(b => b.onclick = () => downloadSnap(b.dataset.k, b));
      $('#l-save').disabled = false;
    } catch (e) {
      $('#s-cnt').textContent = /404/.test(e.message) ? '– Ablage noch nicht aktiv (Plugin neu bereitstellen)' : '– ' + e.message;
      $('#s-list').innerHTML = '<div class="muted">Die Ablage in Plenty läuft über den Serverteil des Plugins. Bis er bereitgestellt ist, geht nur „Datei jetzt herunterladen“.</div>';
      $('#l-save').disabled = true;
    }
  }
  async function downloadSnap(key, btn) {
    btn.disabled = true;
    try {
      const j = await api(SNAP.replace(/s$/, '') + '?key=' + encodeURIComponent(key));
      const byVid = {}; ROWS.forEach(r => byVid[r.vid] = r);
      // vom Server erzeugte Stände haben evtl. keine Namen/EAN → aus den aktuellen Artikeldaten ergänzen
      const rows = (j.rows || []).map(r => { const c = byVid[r.vid] || {}; return { ...r, name: r.name || c.name || '', ean: r.ean || c.ean || '', nr: r.nr || c.nr || '', itemId: r.itemId || c.itemId }; });
      const d = keyDate(key);
      const a = document.createElement('a'); a.href = URL.createObjectURL(csvBlob(rows, d, artTxt(key))); a.download = `Lagerbestand_${stampOf(d)}_${/monatsende/.test(key) ? 'Monatsende' : 'manuell'}.csv`; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { alert('Download: ' + e.message); }
    btn.disabled = false;
  }
  $('#s-head').onclick = () => { const v = $('#s-list').style.display === 'none'; $('#s-list').style.display = v ? '' : 'none'; $('#s-tog').textContent = v ? '▲ ausblenden' : '▼ anzeigen'; };
  $('#l-save').onclick = async () => {
    if (!ROWS.length) return;
    if (!confirm('Aktuellen Lagerbestand jetzt mit Datum und Uhrzeit in Plenty speichern?')) return;
    $('#l-save').disabled = true;
    try {
      const rows = ROWS.filter(r => r.known && (r.phys || r.res || r.net)).map(r => ({ vid: r.vid, itemId: r.itemId, nr: r.nr, name: r.name, ean: r.ean, phys: r.phys, res: r.res, net: r.net, ek: r.ek, pk: r.pk, aktiv: r.aktiv, zq: r.zq }));
      const j = await api(SNAP, { method: 'POST', body: JSON.stringify({ art: 'manuell', rows }) });
      await loadSnaps();
      $('#s-list').style.display = ''; $('#s-tog').textContent = '▲ ausblenden';
      alert('✔ Gespeichert: ' + (j.key || ''));
    } catch (e) { alert('Speichern fehlgeschlagen: ' + e.message); }
    $('#l-save').disabled = false;
  };
  loadSnaps();

  load();
})();
