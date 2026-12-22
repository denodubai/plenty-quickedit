/* Keycoon – Reiter „Offene Aufträge“ (v0.7, 16.12.2026: Versand-Automatik Kleinpaket/Paket/Warenpost Int.)
   Gesamtansicht: Freigabe Versand (5) · B2B-Aufträge Adresse kontrollieren (5.1) · In Versandvorbereitung (4).
   Je Block nach Produktgruppe gruppiert (Kaufland-AT-Kategorie der Variante, Eigenschaft 37).
   Links anhaken → per Knopf in einen anderen Status schieben. Rückgängig schiebt zurück. */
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
    const t = await r.text();
    let j; try { j = t ? JSON.parse(t) : {}; } catch (e) { j = { raw: t }; }
    if (!r.ok) { const ve = j.validation_errors || (j.error && j.error.validation_errors); throw new Error(r.status + ' ' + (j.error && j.error.message || j.message || '') + (ve ? ' → ' + Object.entries(ve).map(([k, v]) => k + ': ' + [].concat(v).join(', ')).join(' | ') : (j.error && j.error.message ? '' : t.slice(0, 200)))); }
    return j;
  };
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const dec = s => String(s ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const CNAME = (() => { let dn = null; try { dn = new Intl.DisplayNames(['de'], { type: 'region' }); } catch (e) {} return cc => { try { return dn ? dn.of(cc) : cc; } catch (e) { return cc; } }; })();
  const eur = n => (Number(n) || 0).toFixed(2).replace('.', ',') + ' €';

  const BLOCKS = [
    { id: 5, name: 'Freigabe Versand', color: '#2e9a6b' },
    { id: 5.1, name: 'B2B-Aufträge Adresse kontrollieren', color: '#d68a00' },
    { id: 4, name: 'In Versandvorbereitung', color: '#2e7d9a' },
    { id: 6.1, name: 'Fehler im Prozess', color: '#c00000' },
    { id: 3.2, name: '⏸ Zurückgestellt – Versand erst später', color: '#6b7a86' },
  ];
  // Zurückstellen: Status 3.2 „In Warteposition“ + interne Notiz „⏸ Versand ab TT.MM.JJJJ … · vorher Status X“ (für alle sichtbar, auch in Plenty)
  // Auftragsart (Plenty typeId) – alles außer normalem Auftrag sichtbar kennzeichnen, z. B. Gewährleistung (0 €)
  const OTYPE = { 2: 'Lieferauftrag', 3: 'Retoure', 4: 'Gutschrift', 5: 'Gewährleistung', 6: 'Reparatur', 7: 'Angebot', 8: 'Vorbestellung' };
  const parentId = o => ((o.orderReferences || []).find(r => r.referenceType === 'parent') || {}).referenceOrderId;
  const typeHtml = o => OTYPE[o.typeId] ? `<div class="otype t${o.typeId}">${o.typeId == 5 ? '🛠 ' : ''}${OTYPE[o.typeId]}${parentId(o) ? ` zu <a href="/plenty/terra/order/order-ui/${parentId(o)}" target="_blank" rel="noopener">${parentId(o)}</a>` : ''}</div>` : '';
  const HOLD_ST = 3.2, HOLD_RE = /⏸\s*Versand ab (\d{1,2})\.(\d{1,2})\.(\d{4})(?:[^·]*)?(?:·\s*vorher Status ([\d.]+))?/;
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // Produktgruppe aus Eigenschaft 37 (Kaufland.at-Kategorie)
  const GROUPS = { 41: 'Feuerfeste Unterlagen', 40: 'Drucker Filamente', 32: 'Dokumententaschen', 75: 'Schilder',
    39: 'Erste Hilfe', 38: 'Schreibtischunterlagen', 43: 'Löschdecke', 31: 'Versandtaschen', 46: 'Stromkabel' };
  const ORDER = [...Object.values(GROUPS), 'Sonstige', 'Gemischt'];

  /* ---------- UI ---------- */
  const root = document.createElement('div'); window.__QE = root;
  root.innerHTML = `
<style>
#ko h2 button.pick{margin-left:14px;background:#fff;color:#1d6b4a;border:0;border-radius:5px;padding:3px 12px;font-weight:700;font-size:13px;cursor:pointer;vertical-align:middle}
#ko h2 button.pick:hover{background:#e6f5ee}
#ko{position:fixed;inset:0;z-index:2147483000;background:#f4f6f8;font:13px/1.35 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2a33;display:flex;flex-direction:column}
#ko header{display:flex;gap:6px;align-items:center;padding:8px 12px;background:#173f52;color:#fff;flex-wrap:wrap;position:relative}
#ko nav.top{display:flex;gap:4px;padding:6px 12px 0;background:#102a36}
#ko nav.top a{color:#000;text-decoration:none;padding:7px 18px;border-radius:6px 6px 0 0;font-weight:700;background:#87ceeb}
#ko nav.top a:hover{background:#b8e3f5;color:#000}
#ko nav.top a.on{background:#fff;color:#000;box-shadow:inset 0 4px 0 #1e6fd9}
#ko header .sep{margin-left:10px;color:#9fb6c1}
#ko .tabs{display:flex;gap:2px;margin-right:10px}
#ko .tabs a{background:#24475a;color:#fff;border-radius:4px 4px 0 0;padding:6px 14px;text-decoration:none}
#ko .tabs a.on{background:#f4f6f8;color:#062633;font-weight:700}
#ko header input[type=text]{padding:5px 8px;border-radius:4px;border:0;width:220px}
#ko button{padding:6px 11px;border:0;border-radius:4px;background:#2e7d9a;color:#fff;cursor:pointer;font:inherit}
#ko button.sec{background:#45606d}
#ko button.hold{background:#6b7a86}
#ko .sm{font-size:12px;color:#555}
#ko .otype{display:inline-block;margin-top:3px;background:#efe3ff;color:#4b2a8a;border-radius:4px;padding:2px 7px;font-weight:800;font-size:12px;white-space:nowrap}
#ko .otype a{color:#4b2a8a;text-decoration:underline}
#ko .otype.t5{background:#ffe6cc;color:#8a3d00}#ko .otype.t5 a{color:#8a3d00}
#ko .holdb{display:inline-block;margin-top:3px;background:#6b7a86;color:#fff;border-radius:4px;padding:2px 7px;font-weight:800;font-size:12px;white-space:nowrap}
#ko .relb{display:inline-block;margin-top:3px;background:#ffe08a;color:#5a3d00;border-radius:4px;padding:2px 7px;font-weight:800;font-size:12px;white-space:nowrap}
#ko button.mv5{background:#2e9a6b}#ko button.mv51{background:#d68a00}#ko button.mv4{background:#2e7d9a}
#ko button:disabled{opacity:.45;cursor:default}
#ko .chips{flex-basis:100%;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#ko .chips button{background:#2b5569;padding:4px 9px}#ko .chips button.on{background:#2e9a6b;font-weight:700}
#ko .chips button.kan{background:#3b4f7a}#ko .chips button.kan.on{background:#5b7fd6;font-weight:700}
#ko .chips button[data-k=Alle]{font-size:15px;font-weight:800;padding:6px 16px;border:2px solid #9db6ff}
#ko .chips button[data-g=Alle]{font-size:15px;font-weight:800;padding:6px 16px;border:2px solid #5fd39e}
#ko .wrap{flex:1;overflow:auto;padding:10px 12px 30px}
#ko .blk{background:#fff;border-radius:6px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
#ko .blk>h2{margin:0;padding:9px 12px;font-size:15px;color:#fff;border-radius:6px 6px 0 0;display:flex;gap:10px;align-items:center;cursor:pointer}
#ko .blk>h2 small{font-weight:400;opacity:.9}
#ko table{border-collapse:collapse;width:100%}
#ko th{background:#dfe6ea;text-align:left;padding:5px 6px;white-space:nowrap;font-weight:600;position:sticky;top:0;z-index:1}
#ko td{padding:5px 6px;border-bottom:1px solid #e6ebee;vertical-align:top}
#ko tr.grp td{background:#eef3f6;font-weight:700;border-top:2px solid #c9d4da}
#ko tr.oh td{background:#f6f7f8}#ko tr.oh td:first-child{text-align:center;color:#6b7a86}
#ko tr.o:hover td{background:#f3f9fc}#ko tr.o.sel td{background:#e3f1ff}
#ko td.r{text-align:right;white-space:nowrap}#ko td.nw{white-space:nowrap}
#ko .it{color:#33505e;font-size:12px;line-height:1.25;white-space:nowrap;max-width:560px;overflow:hidden;text-overflow:ellipsis}
#ko a.ext{color:#2e7d9a;text-decoration:none}#ko a.ext:hover{text-decoration:underline}#ko a.ext.b2b{color:#b05a00;font-weight:700}
#ko td.adr{position:relative;padding-right:30px}
#ko button.ed{position:absolute;right:4px;top:4px;padding:2px 7px;background:#e6ecef;color:#24475a;font-size:13px}
#ko tr.bad button.ed{background:#c00000;color:#fff}
#ko .aerr{display:table;background:#c00000;color:#fff;font-weight:700;font-size:11px;padding:1px 6px;border-radius:3px;margin-bottom:2px}
#ko .awarn{display:table;background:#ffe2a8;color:#7a4a00;font-weight:700;font-size:11px;padding:1px 6px;border-radius:3px;margin-bottom:2px}
#ko tr.bad td{background:#fff3f3}
#ko .chips button.errchip{background:#c00000}#ko .chips button.errchip.on{background:#ff4d4d}
#ko .modal{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:10}
#ko .modal .box{background:#fff;border-radius:8px;width:560px;max-height:90vh;overflow:auto;padding:18px 22px;box-shadow:0 8px 30px rgba(0,0,0,.3)}
#ko .modal h3{margin:0 0 12px;font-size:17px}
#ko .modal label{display:block;margin:7px 0 0;font-size:12px;color:#4b6470}
#ko .modal input,#ko .modal select{width:100%;box-sizing:border-box;padding:8px;border:1px solid #b9c4ca;border-radius:5px;font:inherit;font-size:14px}
#ko .modal input.bad{border-color:#c00000;background:#fff3f3}
#ko .modal .two{display:flex;gap:10px}#ko .modal .two>div{flex:1}
#ko .modal .cnt{float:right;color:#999}
#ko .modal .act{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}
#ko .modal .msg{margin-top:8px;font-weight:600}
#ko button.doc{padding:3px 8px;margin-right:3px;background:#24475a;color:#fff;font-size:13px;font-weight:800;line-height:1.2;border-radius:4px}#ko button.doc[data-doc=invoice]{background:#2e7d9a}#ko .nodoc{display:inline-block;width:27px;text-align:center;color:#aab}
#ko button.doc:hover{filter:brightness(1.2)}#ko button.doc.busy{background:#d6a100}#ko button.doc.err{background:#c00000}
#ko a.oid{font-weight:700;color:#1d2a33;text-decoration:none;border-bottom:1px dotted #2e7d9a}#ko a.oid:hover{color:#2e7d9a}
#ko .modal .box.pdf{width:min(1000px,94vw);height:92vh;display:flex;flex-direction:column;padding:12px 16px}
#ko .modal .box.pdf .ph{display:flex;align-items:center;gap:12px;margin-bottom:8px}#ko .modal .box.pdf h3{margin:0}
#ko .modal .box.pdf .pst{color:#666;font-weight:600}
#ko .modal .box.pdf iframe{flex:1;border:1px solid #d5dde1;border-radius:4px;width:100%}
#ko a.btnl{padding:6px 11px;border-radius:4px;background:#45606d;color:#fff;text-decoration:none}
#ko button.doc.has{background:#2e9a6b}
#ko .note{background:#fff6b3;border-left:4px solid #e0b000;padding:4px 7px;margin-top:4px;font-size:12px;white-space:normal;max-width:420px;border-radius:3px}
#ko .note.int{background:#e8f1ff;border-left-color:#2e7d9a}
#ko .chips button.notechip{background:#b38600}#ko .chips button.notechip.on{background:#e0b000;color:#000}
#ko #ko-busy{position:fixed;inset:0;background:rgba(6,38,51,.55);z-index:20;display:flex;align-items:center;justify-content:center}
#ko #ko-busy .bx{background:#fff;border-radius:12px;padding:28px 44px;min-width:380px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.35)}
#ko #ko-busy .t1{font-size:20px;font-weight:700;margin-top:12px}
#ko #ko-busy .t2{font-size:44px;font-weight:800;color:#2e7d9a;margin:8px 0}
#ko #ko-busy .t3{color:#888;margin-top:10px}
#ko #ko-busy .pb{height:12px;background:#e6ecef;border-radius:6px;overflow:hidden}#ko #ko-busy .pb i{display:block;height:100%;width:0;background:#2e9a6b;transition:width .2s}
#ko #ko-busy .sp{width:38px;height:38px;margin:0 auto;border:4px solid #e6ecef;border-top-color:#2e7d9a;border-radius:50%;animation:kospin 0.8s linear infinite}
@keyframes kospin{to{transform:rotate(360deg)}}
#ko .red{color:#c00000!important;font-weight:700}
#ko .it.ab{color:#b05a00;font-weight:600}
#ko select.shp{padding:3px 4px;border:1px solid #b9c4ca;border-radius:4px;font:inherit;background:#fff}
#ko select.shp.wp{background:#fff3c4;border-color:#d6b43a}
#ko .it.vok{color:#1d6b4a}#ko .it a{color:inherit;text-decoration:underline}
#ko .po{font-size:11px;background:#e8f5ee;color:#1f7a45;border-radius:3px;padding:1px 5px;display:inline-block;margin-bottom:2px}
#ko .auto{font-size:11px;margin-top:3px;padding:2px 5px;border-radius:3px;line-height:1.3;white-space:normal;max-width:190px}#ko .auto small{color:#555}
#ko .auto.kp{background:#fff3c4}#ko .auto.pak{background:#e6eef2}#ko .auto.wpi{background:#e8e1ff}#ko .auto.man{background:#eee;color:#555}#ko .auto.todo{outline:1px solid #d68a00}#ko .auto b{color:#1f7a45}
#ko select.shp.saving{background:#fff6c7}#ko select.shp.ok{background:#d9f5df}#ko select.shp.err{background:#ffd6d6}
#ko .it b{color:#1d2a33}
#ko .neg{color:#999}
#ko .chk{width:16px;height:16px;cursor:pointer}
#ko footer{padding:6px 12px;background:#dfe6ea;display:flex;gap:16px;font-size:12px}
#ko #ko-stat{font-weight:600}
#ko .empty{padding:10px 12px;color:#888}
</style>
<div id="ko">
 <nav class="top"><a href="index.html?tab=p">Preise</a><a href="index.html?tab=c">Eigenschaften</a><a class="on" href="index.html?tab=o">Offene Aufträge</a><a href="index.html?tab=s">Auftragssuche</a><a href="index.html?tab=n">Neuer Auftrag</a><a href="index.html?tab=l">Lagerbestand</a></nav>
 <header>
  <input type="text" id="ko-q" placeholder="Suche: Auftrag, Name, Artikel …">
  <span class="sep">Markierte (<span id="ko-n">0</span>) →</span>
  <button class="mv4" data-to="4" data-l="Versandvorbereitung">Versandvorbereitung</button>
  <button class="mv5" data-to="5" data-l="Freigabe Versand">Freigabe Versand</button>
  <button class="mv51" data-to="5.1" data-l="B2B prüfen">B2B prüfen</button>
  <button class="hold" id="ko-hold" title="Markierte Aufträge zurückstellen: Versand erst ab einem Datum (z. B. Kunde hat Betriebsferien)">⏸ Zurückstellen</button>
  <span class="sep">Versand:</span><span id="ko-shipbtns"></span>
  <span style="margin-left:auto;display:flex;gap:6px">
   <button class="sec" id="ko-auto" title="Von-Hand-Markierungen der markierten Aufträge löschen und Versand-Automatik neu anwenden">🤖 Automatik anwenden</button>
   <button class="sec" id="ko-none">Auswahl leeren</button>
   <button class="sec" id="ko-undo">↶ Rückgängig</button>
   <button class="sec" id="ko-reload" title="Zwischenspeicher leeren und alles neu laden">⟳ Neu laden</button>
  </span>
  <div class="chips" id="ko-chips"></div>
  <div class="chips" id="ko-kan"></div>
 </header>
 <div class="wrap" id="ko-wrap"></div>
 <footer><span id="ko-info">Lade …</span><span id="ko-stat"></span><span style="margin-left:auto;color:#666">Gruppen-Kästchen = ganze Gruppe markieren · Klick auf Blocktitel = auf-/zuklappen · Shift-Klick = Bereich markieren</span></footer>
</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const info = t => $('#ko-info').textContent = t;
  const stat = t => $('#ko-stat').textContent = t;

  let ORDERS = [], VGROUP = {}, VNUM = {}, VDIM = {}, REF = {}, PAY = {}, PAYKEY = {}, SHIP = {}, CTRY = {}, SEL = new Set(), LAST = null, FOLD = {}, CHIP = 'Alle', lastClick = null;
  try { FOLD = JSON.parse(localStorage.koFold || '{}'); } catch (e) {}

  async function pages(base) {
    let out = [], p = 1, last = false;
    while (!last) { const j = await api(base + (base.includes('?') ? '&' : '?') + 'page=' + p); out = out.concat(j.entries || []); last = j.isLastPage !== false; p++; if (p > 60) break; }
    return out;
  }
  async function loadMeta() {
    if (Object.keys(REF).length) return;
    try { const c = JSON.parse(localStorage.koMeta || 'null'); if (c && Date.now() - c.t < 864e5 && Object.keys(c.SHIP || {}).length) { Object.assign(REF, c.REF); Object.assign(PAY, c.PAY); Object.assign(PAYKEY, c.PAYKEY); Object.assign(SHIP, c.SHIP); Object.assign(CTRY, c.CTRY); return; } } catch (e) {}
    const [refs, pays, ships, ctry] = await Promise.all([api('/rest/orders/referrers'), api('/rest/payments/methods'), api('/rest/orders/shipping/presets'), api('/rest/orders/shipping/countries')]);
    const arr = x => Array.isArray(x) ? x : Array.isArray(x && x.entries) ? x.entries : Object.values(x || {});
    arr(refs).forEach(r => REF[Number(r.id)] = r.name || r.backendName);
    arr(pays).forEach(p => { PAY[p.id] = p.name; PAYKEY[p.id] = p.paymentKey; });
    arr(ships).forEach(s => { if (s && s.id) SHIP[s.id] = s.backendName; });
    arr(ctry).forEach(c => CTRY[c.id] = c.isoCode2);
    try { localStorage.koMeta = JSON.stringify({ t: Date.now(), REF, PAY, PAYKEY, SHIP, CTRY }); } catch (e) {}
  }
  async function loadGroups(vids) {
    const need = vids.filter(v => !(v in VGROUP));
    if (!need.length) return;
    const chunks = []; for (let i = 0; i < need.length; i += 100) chunks.push(need.slice(i, i + 100));
    const res = await Promise.all(chunks.map(c => api('/rest/items/variations?itemsPerPage=250&with=properties&id=' + c.join(','))));
    let vs = res.flatMap(j => j.entries || []);
    need.forEach(id => { VGROUP[id] = 'Sonstige'; });
    vs.forEach(v => { VDIM[v.id] = { w: Number(v.weightG) || 0, l: Number(v.lengthMM) || 0, b: Number(v.widthMM) || 0, h: Number(v.heightMM) || 0 }; const p = (v.properties || []).find(x => x.propertyId == 37); const val = p && p.relationValues && p.relationValues[0] && p.relationValues[0].value; VGROUP[v.id] = GROUPS[val] || 'Sonstige'; VNUM[v.id] = v.number; });
    try { localStorage.koVG3 = JSON.stringify({ t: Date.now(), m: VGROUP, n: VNUM, d: VDIM }); } catch (e) {}
  }
  async function load() {
    info('Lade Aufträge …'); SEL.clear();
    if (!Object.keys(VGROUP).length) { try { const c = JSON.parse(localStorage.koVG3 || 'null'); if (c && Date.now() - c.t < 432e5) { Object.assign(VGROUP, c.m); Object.assign(VNUM, c.n || {}); Object.assign(VDIM, c.d || {}); } } catch (e) {} }
    const [, os, held] = await Promise.all([loadMeta(), pages('/rest/orders?statusFrom=4&statusTo=6.1&itemsPerPage=250&with[]=addresses&with[]=orderReferences'), pages('/rest/orders?statusFrom=3.2&statusTo=3.2&itemsPerPage=250&with[]=addresses&with[]=orderReferences').catch(() => [])]);
    ORDERS = [...os, ...held.filter(o => o.statusId == HOLD_ST)];
    ORDERS = ORDERS.filter(o => BLOCKS.some(b => b.id == o.statusId));
    await loadGroups([...new Set(ORDERS.flatMap(o => o.orderItems.map(i => i.itemVariationId).filter(x => x > 0)))]);
    ORDERS.forEach(o => {
      const its = o.orderItems.filter(i => i.itemVariationId > 0 && i.typeId !== 6);
      const gs = [...new Set(its.map(i => VGROUP[i.itemVariationId] || 'Sonstige'))];
      o._grp = gs.length === 1 ? gs[0] : gs.length ? 'Gemischt' : 'Sonstige';
      deriveAddr(o);
      const prop = t => ((o.properties || []).find(p => p.typeId == t) || {}).value;
      o._ext = prop(7) || ''; o._pay = PAY[prop(3)] || ''; o._invoice = PAYKEY[prop(3)] === 'INVOICE' && /woocommerce/i.test(REF[Number(o.referrerId)] || ''); o._shipId = String(prop(2) || '');
      o._ref = REF[Number(o.referrerId)] || String(o.referrerId);
      o._err = addrIssues(o);
      const am = (o.amounts || []).find(a => a.isSystemCurrency) || (o.amounts || [])[0] || {};
      o._sum = am.invoiceTotal ?? am.grossTotal ?? 0;
      o._qty = its.reduce((s, i) => s + Number(i.quantity || 0), 0);
      o._date = ((o.dates || []).find(d => d.typeId == 2) || {}).date || o.createdAt;
      o._items = o.orderItems.filter(i => i.typeId !== 6 && !(i.itemVariationId > 0 ? false : (/^\s*(discount|rabatt|coupon|gutschein)/i.test(dec(i.orderItemName)) || [4, 5, 7].includes(i.typeId) || ((i.amounts || [])[0] || {}).priceGross < 0)));
      o._txt = [o.id, o._ext, o._name, o._addr, o._ref, ...o._items.map(i => i.orderItemName)].join(' ').toLowerCase();
    });
    ORDERS.forEach(o => o._auto = decideShip(o));
    buildChips(); buildShipBtns(); render(); count();
    loadNotes(); loadHolds().then(() => stripPO()).then(() => fixFirm()).then(() => fixHouseNo()).then(autoShip);
    info(`${ORDERS.length} Aufträge · Stand ${new Date().toLocaleTimeString().slice(0, 5)}`);
  }

  /* ---------- Versand-Automatik: Kleinpaket (Warenpost) / Paket / Warenpost International ----------
     DHL Kleinpaket: max. 35,3 × 25 × 8 cm, 1000 g, Haftung nur 20 €.  Warenpost Int.: 35,3 × 25 × 10 cm, 1000 g.
     Gewicht = Bruttogewicht der Varianten + 17 g Umschlag je Sendung.  FireMat-Tücher (außer Gold/Rollen) werden gefaltet. */
  // Plenty: Profil „Warenpost“ = DE → Kleinpaket (62 01), EU → Warenpost International (66 01). Nicht-EU nur Paket.
  const EU = new Set('AT BE BG CY CZ DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '));
  const ENVELOPE_G = 17, KP_MAX_UNITS = 4, KP_MAX_G = 1000, KP_MAX_VALUE = 100, AUTO_STATUS = [4, 5, 5.1];
  const shipIdBy = re => (Object.entries(SHIP).find(([, n]) => re.test(n)) || [])[0] || null;
  const SHIP_KP = () => shipIdBy(/warenpost(?!.*int)|kleinpaket/i), SHIP_PAK = () => shipIdBy(/^paket/i) || shipIdBy(/paket/i), SHIP_WPI = () => shipIdBy(/warenpost.*int|international/i);
  let MANUAL = {}; try { MANUAL = JSON.parse(localStorage.koShipManual || '{}'); } catch (e) {}
  const saveManual = () => { try { const cut = Date.now() - 30 * 864e5; Object.keys(MANUAL).forEach(k => { if (MANUAL[k] < cut) delete MANUAL[k]; }); localStorage.koShipManual = JSON.stringify(MANUAL); } catch (e) {} };
  function decideShip(o) {
    const its = (o.orderItems || []).filter(i => i.itemVariationId > 0 && [1, 2, 3].includes(i.typeId) && Number(i.quantity) > 0);
    if (!its.length) return null;
    const P = (why, extra) => ({ k: 'PAK', why, ...extra });
    const units = its.reduce((n, i) => n + Number(i.quantity), 0);
    if (units > KP_MAX_UNITS) return P(`${units} Stück > ${KP_MAX_UNITS} – sicherer als Paket`);
    // Vorgaben Keycoon (17.12.2026): FireMats ab 3 Stück → Paket · Winkelschild 15×15 bis 3 Stück Warenpost, 20×20 immer Paket
    // Black Edition 19×19 / 33×33 / 46×46 passen in die Warenpost, größere nicht
    let g = ENVELOPE_G, stack = 0, fmUnits = 0, wk15 = 0;
    for (const i of its) {
      const d = VDIM[i.itemVariationId] || {}, q = Number(i.quantity), nm = dec(i.orderItemName).toLowerCase();
      if (!(d.w > 0)) return P('Gewicht fehlt bei ' + (VNUM[i.itemVariationId] || i.itemVariationId));
      g += d.w * q;
      if (/winkelschild/.test(nm)) {
        const big = /20\s?x\s?20/.test(nm) || Math.max(d.l, d.b, d.h) >= 190;
        if (big) return P('Winkelschild 20×20 → immer Paket');
        wk15 += q; if (wk15 > 3) return P(`${wk15} Winkelschilder 15×15 > 3 → Paket`);
        stack += 30 + (q - 1) * 3; continue; // werden flach gedrückt / ineinandergesteckt
      }
      const fm = /firemat|feuerfeste unterlage|brandschutz(unterlage|matte)/.test(nm);
      if (fm && /rolle|\b50\s?m\b/.test(nm)) return P('FireMat-Rolle');
      if (fm && !/tasche|mappe|koffer|rucksack/.test(nm)) { fmUnits += q; if (fmUnits >= 3) return P(`${fmUnits} FireMats – ab 3 Stück Paket (sicherer)`); }
      if (fm && /black/.test(nm) && !/tasche|mappe|koffer|rucksack/.test(nm)) {
        if (/set/.test(nm) || !/\b(19|33|46)\s?x\s?(19|33|46)\b/.test(nm)) return P('Black Edition (Größe/Set) passt nicht in die Warenpost');
        stack += 10 * q; continue;
      }
      if (fm && !/gold/.test(nm) && /silk|green|unterlage|matte/.test(nm) && !/tasche|mappe|koffer|rucksack/.test(nm)) { stack += 10 * q; continue; } // Tuch, wird gefaltet
      const m = [d.l, d.b, d.h].sort((a, b) => b - a);
      if (!(m[0] > 0)) return P('Maße fehlen bei ' + (VNUM[i.itemVariationId] || i.itemVariationId));
      if (m[0] > 353 || m[1] > 250) return P(`zu groß (${Math.round(m[0] / 10)}×${Math.round(m[1] / 10)} cm)`);
      stack += VGROUP[i.itemVariationId] === 'Schilder' ? Math.max(m[2], 2) + (q - 1) * 3 : Math.max(m[2], 2) * q; // Schilder lassen sich ineinander stapeln
    }
    const kg = g;
    if (/otto/i.test(o._ref)) return P('Otto (Retourenlabel)', { g: kg });
    if (g > KP_MAX_G) return P(`${(g / 1000).toFixed(2).replace('.', ',')} kg > 1 kg`, { g: kg });
    if (o._sum > KP_MAX_VALUE) return P(`Wert ${eur(o._sum)} > ${KP_MAX_VALUE} € (Kleinpaket haftet nur bis 20 €)`, { g: kg });
    if (o._abroad) { const cc = CTRY[(o._dA || {}).countryId] || ''; if (!EU.has(cc)) return P(`Nicht-EU (${cc}) – Warenpost nur EU`, { g: kg }); return stack <= 100 ? { k: 'WPI', why: `EU (${cc}), klein & leicht`, g: kg } : P(`zu dick (${Math.round(stack / 10)} cm > 10 cm)`, { g: kg }); }
    return stack <= 80 ? { k: 'KP', why: 'klein & leicht', g: kg } : P(`zu dick (${Math.round(stack / 10)} cm > 8 cm)`, { g: kg });
  }
  const AUTO_LBL = { KP: 'Kleinpaket', PAK: 'Paket', WPI: 'Warenpost Int.' };
  function autoTarget(a) { return a ? (a.k === 'KP' ? SHIP_KP() : a.k === 'WPI' ? (SHIP_WPI() || SHIP_KP()) : SHIP_PAK()) : null; }
  function autoHtml(o) {
    const a = o._auto; if (!a) return '';
    const t = autoTarget(a), gtxt = a.g ? ' · ' + a.g + ' g' : '';
    if (MANUAL[o.id]) return `<div class="auto man" title="Von Hand gewählt – Automatik lässt diesen Auftrag in Ruhe. Vorschlag wäre: ${esc(AUTO_LBL[a.k])} (${esc(a.why)})">✋ von Hand</div>`;
    if (a.k === 'WPI' && !t) return `<div class="auto wpi" title="${esc(a.why)}">📮 Vorschlag: Warenpost Int.${gtxt}<br><small>Versandprofil fehlt in Plenty</small></div>`;
    const ok = t && String(t) === String(o._shipId);
    return `<div class="auto ${a.k.toLowerCase()}${ok ? '' : ' todo'}" title="${esc(a.why)}">🤖 ${esc(AUTO_LBL[a.k])}${gtxt}${o._autoSet ? ' <b>✔ umgestellt</b>' : ok ? '' : ' ⚠'}<br><small>${esc(a.why)}</small></div>`;
  }
  async function autoShip() {
    const todo = ORDERS.filter(o => AUTO_STATUS.includes(Number(o.statusId)) && o._auto && !MANUAL[o.id]).filter(o => { const t = autoTarget(o._auto); return t && String(t) !== String(o._shipId); });
    if (!todo.length) { autoSummary(); return; }
    let ok = 0;
    for (const o of todo) { stat(`🤖 Versandart ${ok + 1}/${todo.length} …`); if (await setShip(o.id, autoTarget(o._auto), null, true)) { o._autoSet = true; ok++; } }
    render(); autoSummary(ok);
  }
  function autoSummary(changed) {
    const os = ORDERS.filter(o => AUTO_STATUS.includes(Number(o.statusId)) && o._auto), c = k => os.filter(o => o._auto.k === k).length;
    stat(`🤖 Versand-Automatik: ${c('KP')} Kleinpaket · ${c('PAK')} Paket · ${c('WPI')} Warenpost Int.${changed ? ` · ${changed} umgestellt` : ' · alles passt'}`);
  }

  /* ---------- Amazon B2B: PO-Nummer aus der Lieferadresse entfernen ----------
     Amazon schreibt die Bestellnummer des Kunden (z. B. „PO880V1707“, „PO 202624283“) in Adresszusatz/Namenszusatz.
     Auf die Rechnung setzt Amazon sie selbst – auf dem Paketlabel stört sie. Nur Lieferadresse, nur Amazon, nur vor dem Versand. */
  const PO_RE = /(^|[\s,;\/(])PO\s?[-#:.]?\s?\d[0-9A-Z\-\/]{3,}(?=$|[\s,;\/)])/gi;
  const PO_FIELDS = ['name4', 'address3', 'address4', 'name2', 'name3', 'name1'];
  const ADR_KEYS = ['name1', 'name2', 'name3', 'name4', 'address1', 'address2', 'address3', 'address4', 'postalCode', 'town', 'countryId'];
  function poFind(o) {
    if (!/amazon/i.test(o._ref) || !AUTO_STATUS.includes(Number(o.statusId))) return null;
    const a = o._dA; if (!a || !a.id) return null;
    const ch = {}, found = [];
    PO_FIELDS.forEach(k => { const v = String(a[k] || ''); if (!v) return; const m = v.match(PO_RE); if (!m) return; const nv = v.replace(PO_RE, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,;\/\-()]+|[\s,;\/\-(]+$/g, '').trim(); if (k === 'name1' && !nv) return; ch[k] = nv; found.push(...m.map(x => x.trim().replace(/^[,;\/(]\s*/, ''))); });
    return found.length ? { ch, found } : null;
  }
  // Hausnummer an der falschen Stelle → gleich selbst korrigieren (nur eindeutige Fälle)
  function hnFix(o) {
    const a = o._dA || {}, t = v => String(v || '').trim();
    if (!a.id || t(a.address2)) return null;
    if (/packstation|postfiliale|paketshop|filiale/i.test(t(a.address1) + ' ' + t(a.name4))) return null;
    const HN = '(\\d{1,4}\\s?[a-zA-Z]?(?:\\s?[-/]\\s?\\d{1,4}\\s?[a-zA-Z]?)?)';
    // 1) Hausnummer steht allein im Adresszusatz
    if (new RegExp('^' + HN + '$').test(t(a.address3)) && t(a.address1) && !/\d/.test(t(a.address1))) return { ch: { address2: t(a.address3), address3: '' }, why: 'Hausnr. aus Adresszusatz' };
    // 2) „Musterstr. 12a“ → Straße + Hausnr.
    let m = t(a.address1).match(new RegExp('^(.*?[A-Za-zÄÖÜäöüß.])\\s*' + HN + '$'));
    if (m && m[1].replace(/[^A-Za-zÄÖÜäöüß]/g, '').length >= 3) return { ch: { address1: m[1].trim(), address2: m[2].replace(/\s+/g, '') }, why: 'Hausnr. aus Straße' };
    // 3) Ausland: „12 rue de la Paix“ → Straße + Hausnr.
    if ((CTRY[a.countryId] || 'DE') !== 'DE') {
      m = t(a.address1).match(new RegExp('^' + HN + '[,\\s]+(\\D.{2,})$'));
      if (m) return { ch: { address1: m[2].trim(), address2: m[1].replace(/\s+/g, '') }, why: 'Hausnr. aus Straße' };
    }
    return null;
  }
  // Firma steht in Vor-/Nachname (z. B. Amazon B2B: „Julius Kübler Treesense“ + „GmbH“) → ins Firmenfeld schieben
  const LEGAL = /(^|[\s,&.])(GmbH|mbH|AG|KG|UG|OHG|GbR|e\.\s?V\.?|eV|eG|SE|KGaA|Ltd\.?|Limited|Inc\.?|LLC|S\.?A\.?R\.?L\.?|SARL|SAS|S\.?A\.?|B\.?V\.?|N\.?V\.?|S\.?p\.?A\.?|S\.?r\.?l\.?|sp\.\s?z\s?o\.?o\.?|s\.r\.o\.|Co\.?\s?KG|Stiftung|Landkreis|Kreisverwaltung|Universität|Hochschule|Klinikum|Krankenhaus)($|[\s,.)])/i;
  function firmFix(a) {
    const t = v => String(v || '').trim();
    if (!a || !a.id || t(a.name1)) return null;
    const full = [t(a.name2), t(a.name3)].filter(Boolean).join(' ');
    if (!full || !LEGAL.test(full)) return null;
    return { name1: full.slice(0, 50), name2: '', name3: '' };
  }
  async function fixFirm() {
    const done = new Set(); let ok = 0, n = 0;
    for (const o of ORDERS) {
      for (const a of [o._dA, o._bA]) {
        const ch = firmFix(a); if (!ch) continue;
        n++;
        if (!done.has(a.id)) {
          const body = {}; ADR_KEYS.forEach(k => body[k] = k === 'countryId' ? a[k] : (a[k] ?? '')); Object.assign(body, ch);
          try { await api('/rest/accounts/addresses/' + a.id, { method: 'PUT', body: JSON.stringify(body) }); done.add(a.id); ok++; } catch (e) { o._firmfix = '✖ ' + e.message; continue; }
        }
        (o.addresses || []).filter(x => x.id === a.id).forEach(x => Object.assign(x, ch));
        o._firmfix = 'Firma aus Namensfeld';
      }
      if (o._firmfix && !/^✖/.test(o._firmfix)) { deriveAddr(o); o._err = addrIssues(o); }
    }
    if (n) { render(); stat(`🏢 Firmenname bei ${ok} Adresse(n) ins Firmenfeld verschoben`); }
    return ok;
  }
  async function fixHouseNo() {
    const todo = ORDERS.filter(o => o._err && o._err.e.some(x => /^Hausnr\. steht/.test(x))).map(o => [o, hnFix(o)]).filter(x => x[1]);
    let ok = 0;
    for (const [o, f] of todo) {
      const a = o._dA, body = {};
      ADR_KEYS.forEach(k => body[k] = k === 'countryId' ? a[k] : (a[k] ?? ''));
      Object.assign(body, f.ch);
      try {
        await api('/rest/accounts/addresses/' + a.id, { method: 'PUT', body: JSON.stringify(body) });
        (o.addresses || []).filter(x => x.id === a.id).forEach(x => Object.assign(x, f.ch));
        deriveAddr(o); o._err = addrIssues(o); o._hnfix = f.why; ok++;
      } catch (e) { o._hnfix = '✖ ' + e.message; }
    }
    if (todo.length) { render(); stat(`🏠 Hausnummer bei ${ok}/${todo.length} Lieferadressen automatisch korrigiert`); }
    return ok;
  }
  async function stripPO() {
    const todo = ORDERS.map(o => [o, poFind(o)]).filter(x => x[1]);
    let ok = 0;
    for (const [o, f] of todo) {
      const a = o._dA, body = {};
      ADR_KEYS.forEach(k => body[k] = k === 'countryId' ? a[k] : (a[k] ?? ''));
      Object.assign(body, f.ch);
      try {
        await api('/rest/accounts/addresses/' + a.id, { method: 'PUT', body: JSON.stringify(body) });
        (o.addresses || []).filter(x => x.id === a.id).forEach(x => Object.assign(x, f.ch));
        deriveAddr(o); o._err = addrIssues(o); o._po = f.found.join(', '); ok++;
      } catch (e) { o._po = '✖ ' + e.message; }
    }
    if (todo.length) { render(); stat(`✂ Amazon B2B: PO-Nummer bei ${ok}/${todo.length} Lieferadressen entfernt`); }
    return ok;
  }

  // USt-ID prüfen (offline): Format je EU-Land + Prüfziffer BE/DE/AT/NL; echte Prüfung nur im VIES-Portal
  const VAT_RE = { AT: /^ATU\d{8}$/, BE: /^BE[01]\d{9}$/, BG: /^BG\d{9,10}$/, CY: /^CY\d{8}[A-Z]$/, CZ: /^CZ\d{8,10}$/, DE: /^DE\d{9}$/, DK: /^DK\d{8}$/, EE: /^EE\d{9}$/, EL: /^EL\d{9}$/, ES: /^ES[0-9A-Z]\d{7}[0-9A-Z]$/, FI: /^FI\d{8}$/, FR: /^FR[0-9A-Z]{2}\d{9}$/, HR: /^HR\d{11}$/, HU: /^HU\d{8}$/, IE: /^IE\d{7}[A-Z]{1,2}$|^IE\d[A-Z+*]\d{5}[A-Z]$/, IT: /^IT\d{11}$/, LT: /^LT(\d{9}|\d{12})$/, LU: /^LU\d{8}$/, LV: /^LV\d{11}$/, MT: /^MT\d{8}$/, NL: /^NL\d{9}B\d{2}$/, PL: /^PL\d{10}$/, PT: /^PT\d{9}$/, RO: /^RO\d{2,10}$/, SE: /^SE\d{12}$/, SI: /^SI\d{8}$/, SK: /^SK\d{10}$/ };
  function vatCheck(raw) {
    let v = String(raw || '').toUpperCase().replace(/^(UST|VAT|TVA|BTW|IVA)[-\s.]*(ID(NR)?|NR|NO|N°)?[.:\s]*/i, '').replace(/[\s.\-\/]/g, '');
    if (v.startsWith('GR')) v = 'EL' + v.slice(2);
    const cc = v.slice(0, 2), re = VAT_RE[cc];
    if (!re) return { v, ok: false, msg: 'kein EU-Format' };
    if (!re.test(v)) return { v, ok: false, msg: 'Format falsch' };
    const d = v.slice(2);
    if (cc === 'BE' && 97 - (Number(d.slice(0, 8)) % 97) !== Number(d.slice(8))) return { v, ok: false, msg: 'Prüfziffer falsch' };
    if (cc === 'DE') { let p = 10; for (let i = 0; i < 8; i++) { let s2 = (Number(d[i]) + p) % 10; if (!s2) s2 = 10; p = (2 * s2) % 11; } if ((11 - p) % 10 !== Number(d[8])) return { v, ok: false, msg: 'Prüfziffer falsch' }; }
    return { v, ok: true, msg: ['BE', 'DE'].includes(cc) ? 'Format + Prüfziffer ok' : 'Format ok' };
  }
  // echte Prüfung über Plenty (gleiche Funktion wie „UmStID überprüfen“ im Auftrag → VIES)
  let VATRES = {}; try { VATRES = JSON.parse(localStorage.koVat || '{}'); } catch (e) {}
  const VATPEND = new Set();
  function viesCheck(v) {
    const c = VATRES[v]; if ((c && Date.now() - c.t < 864e5) || VATPEND.has(v)) return;
    VATPEND.add(v);
    api('/rest/orders/vat_numbers/check/', { method: 'POST', body: JSON.stringify({ vatNumber: v }) })
      .then(r => ({ valid: !!r.valid, name: r.name || '', address: String(r.address || '').replace(/\s*\n\s*/g, ', ') }))
      .catch(e => ({ valid: false, err: /not valid/i.test(e.message) ? '' : e.message }))
      .then(r => { VATRES[v] = Object.assign(r, { t: Date.now() }); VATPEND.delete(v); try { localStorage.koVat = JSON.stringify(VATRES); } catch (e) {} render(); });
  }
  const vatHtml = o => {
    let raw = o._vat;
    if (!raw) { const n = (o._notes || []).map(c => String(c.text || '').replace(/<[^>]+>/g, ' ')).join(' '); const m = n.match(/\b(AT\s?U|BE|BG|CY|CZ|DE|DK|EE|EL|GR|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK)[\s.\-]?[0-9A-Z][0-9A-Z.\s\-]{6,16}\b/); raw = m ? m[0] : ''; }
    if (!raw) return '';
    const c = vatCheck(raw);
    if (c.ok) viesCheck(c.v);
    const vr = VATRES[c.v];
    const vies = !c.ok ? '' : !vr ? ' · <span class="sm">⏳ VIES …</span>' : vr.err ? ` · <span class="sm">VIES nicht erreichbar</span>` : vr.valid ? ` · <b>✔ gültig (VIES)</b>${vr.name ? ` <span class="sm">${esc(vr.name)}${vr.address ? ', ' + esc(vr.address) : ''}</span>` : ''}` : ' · <b style="color:#c00000">✖ UNGÜLTIG laut VIES – kein Netto!</b>';
    if (c.ok && vr && !vr.err) return `<div class="it ${vr.valid ? 'vok' : 'red'}" title="Geprüft über Plenty/VIES am ${new Date(vr.t).toLocaleString('de-DE')}">USt-ID: <b>${esc(c.v)}</b>${c.v !== String(raw).trim() ? ` <span class="sm">(stand als „${esc(String(raw).trim())}“)</span>` : ''}${vies}</div>`;
    return `<div class="it ${c.ok ? 'vok' : 'red'}" title="Offline-Prüfung: ${esc(c.msg)}. Ob die Nummer wirklich gültig ist und zur Firma passt, zeigt nur VIES.">USt-ID: <b>${esc(c.v)}</b>${c.v !== String(raw).trim() ? ` <span class="sm">(stand als „${esc(String(raw).trim())}“)</span>` : ''} ${c.ok ? '✔ Format' : '✖ ' + esc(c.msg)}${vies} · <a href="https://ec.europa.eu/taxation_customs/vies/#/vat-validation" target="_blank" rel="noopener" onclick="event.stopPropagation();try{navigator.clipboard.writeText('${esc(c.v.slice(2))}')}catch(e){}" title="VIES öffnen – Nummer (ohne Länderkürzel) wird in die Zwischenablage kopiert">in VIES prüfen ↗</a></div>`;
  };
  function deriveAddr(o) {
    const adr = t => (o.addresses || []).find(a => a.pivot && a.pivot.typeId == t);
    const bill = adr(1) || {}, a = adr(2) || bill;
    o._dA = a; o._bA = bill;
    const nm = x => [x.name1, [x.name2, x.name3].filter(Boolean).join(' '), x.name4].filter(Boolean).join(' · ');
    o._name = nm(a); o._bill = nm(bill) !== o._name ? nm(bill) : '';
    const cc = CTRY[a.countryId] || '';
    o._addr = [[a.address1, a.address2].filter(Boolean).join(' '), a.address3, a.address4, [a.postalCode, a.town].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    o._abroad = cc && cc !== 'DE';
    o._land = o._abroad ? (CNAME(cc) + ' (' + cc + ')') : '';
    const opt = (x, t) => ((x.options || []).find(op => op.typeId == t) || {}).value || '';
    o._mail = opt(bill, 5) || opt(a, 5);
    o._vat = bill.taxIdNumber || opt(bill, 1) || a.taxIdNumber || opt(a, 1) || '';
  }
  // Adressprüfung vor dem Druck (DHL-Grenzen: Name/Straße 50, Hausnr. 10, Ort 40)
  function addrIssues(o) {
    const a = o._dA || {}, e = [], w = [];
    const s = v => String(v || '').trim();
    const pack = /packstation|postfiliale|paketshop|filiale/i.test(s(a.address1) + ' ' + s(a.name4));
    if (!s(a.address1)) e.push('Straße fehlt');
    if (!pack && !s(a.address2)) e.push(/^\d+\s*[a-z]?$/i.test(s(a.address3)) ? 'Hausnr. steht im Adresszusatz' : /\d/.test(s(a.address1)) ? 'Hausnr. steht in der Straße' : 'Hausnummer fehlt');
    if (s(a.address2).length > 10) e.push('Hausnr. zu lang');
    if (s(a.address1).length > 50) e.push('Straße zu lang');
    ['name1', 'name2', 'name3', 'name4'].forEach(k => { if (s(a[k]).length > 50) e.push((k === 'name1' ? 'Firma' : 'Name') + ' zu lang (' + s(a[k]).length + ')'); });
    if (s(a.town).length > 40) e.push('Ort zu lang');
    if (!s(a.town)) e.push('Ort fehlt');
    if ((CTRY[a.countryId] || 'DE') === 'DE' && !/^\d{5}$/.test(s(a.postalCode))) e.push('PLZ falsch');
    if (!s(a.name2) && !s(a.name3) && !s(a.name1)) e.push('Name fehlt');
    if (/amazon/i.test(o._ref) && /b2b/i.test(o._ref) && !s(a.name1)) w.push('Firma fehlt');
    return { e, w };
  }
  // Notizen (Kundenhinweis aus WooCommerce etc. = Plenty-Notizen am Auftrag)
  // reine USt-ID-Notiz (z. B. „USt-IdNr.: DE331067297“) – bei Lieferung in DE unwichtig
  const isVatNote = t => { t = String(t || '').replace(/<[^>]+>/g, ' ').trim(); return t.length < 70 && /(ust|vat|umsatzsteuer|steuer-?nr|tax)/i.test(t) && /[A-Z]{2}\s?[0-9A-Z]{8,12}/.test(t); };
  let NOTECACHE = {}; try { NOTECACHE = JSON.parse(localStorage.koNotes || '{}'); } catch (e) {}
  async function loadNotes() {
    const keep = c => !c.userId && String(c.text || '').trim() && !/^Retourensendung angemeldet/i.test(c.text);
    const apply = (o, list) => { o._notes = (list || []).filter(c => keep(c) && !(!o._abroad && isVatNote(c.text))); };
    // Amazon/Otto: dort gibt es keine Kundenhinweise → nicht abfragen
    const todo = ORDERS.filter(o => !o._notesLoaded && !/amazon|otto/i.test(o._ref));
    // sofort aus dem Zwischenspeicher anzeigen
    let shown = false;
    todo.forEach(o => { if (NOTECACHE[o.id]) { apply(o, NOTECACHE[o.id]); shown = true; } });
    if (shown) { buildChips(); render(); }
    // Shop-Aufträge zuerst, dann parallel (12 gleichzeitig)
    todo.sort((a, b) => (/woo|shop|mandant/i.test(b._ref) ? 1 : 0) - (/woo|shop|mandant/i.test(a._ref) ? 1 : 0));
    let idx = 0, changed = false;
    const worker = async () => {
      while (idx < todo.length) {
        const o = todo[idx++];
        try {
          const j = await api('/rest/comments/order/' + o.id);
          const list = (Array.isArray(j) ? j : j.entries || []).filter(keep).map(c => ({ text: c.text, userId: c.userId }));
          const before = JSON.stringify(o._notes || []);
          apply(o, list); NOTECACHE[o.id] = list; o._notesLoaded = true;
          if (JSON.stringify(o._notes) !== before) changed = true;
        } catch (e) { o._notesLoaded = true; }
      }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    try { const ids = new Set(ORDERS.map(o => String(o.id))); Object.keys(NOTECACHE).forEach(k => { if (!ids.has(k)) delete NOTECACHE[k]; }); localStorage.koNotes = JSON.stringify(NOTECACHE); } catch (e) {}
    if (changed) { buildChips(); render(); }
  }
  const noteHtml = o => (o._notes || []).map(c => `<div class="note${c.userId ? ' int' : ''}"><b>${c.userId ? '🗒 Interne Notiz' : '📝 Kundenhinweis'}:</b> ${esc(dec(String(c.text).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))).replace(/\n+/g, '<br>')}</div>`).join('');
  // Kanal-Filter (Herkunft)
  const KAN = [['Amazon', /amazon/i], ['Otto', /otto/i], ['WooCommerce', /woo/i], ['Kaufland', /kaufland/i], ['eBay', /ebay/i]];
  const kanOf = o => (KAN.find(([, re]) => re.test(o._ref)) || ['Sonstige'])[0];
  let KANAL = 'Alle'; try { KANAL = localStorage.koKanal || 'Alle'; } catch (e) {}
  const kanOk = o => KANAL === 'Alle' || kanOf(o) === KANAL;
  function buildKan() {
    const cnt = {}; ORDERS.forEach(o => { const k = kanOf(o); cnt[k] = (cnt[k] || 0) + 1; });
    const list = ['Alle', ...KAN.map(k => k[0]), 'Sonstige'].filter(k => k === 'Alle' || cnt[k]);
    if (!list.includes(KANAL)) KANAL = 'Alle';
    $('#ko-kan').innerHTML = '<span>Kanal:</span>' + list.map(k => `<button data-k="${esc(k)}" class="kan${k === KANAL ? ' on' : ''}">${esc(k)}${k === 'Alle' ? ' (' + ORDERS.length + ')' : ' (' + cnt[k] + ')'}</button>`).join('');
    $('#ko-kan').querySelectorAll('button').forEach(b => b.onclick = () => { KANAL = b.dataset.k; try { localStorage.koKanal = KANAL; } catch (e) {} buildKan(); buildChips(); render(); });
  }
  function buildChips() {
    buildKan();
    root.querySelectorAll('header button[data-to]').forEach(b => { const n = ORDERS.filter(o => o.statusId == Number(b.dataset.to)).length; b.textContent = b.dataset.l + ' (' + n + ')'; });
    const cnt = {}; ORDERS.filter(o => o.statusId == 5 && kanOk(o)).forEach(o => cnt[o._grp] = (cnt[o._grp] || 0) + 1);
    const nErr = ORDERS.filter(o => kanOk(o) && o._err && o._err.e.length).length, nNote = ORDERS.filter(o => kanOk(o) && o._notes && o._notes.length).length;
    $('#ko-chips').innerHTML = '<span>Gruppe:</span>' + ['Alle', ...ORDER.filter(g => cnt[g])].map(g =>
      `<button data-g="${esc(g)}" class="${g === CHIP ? 'on' : ''}">${esc(g)}${g === 'Alle' ? '' : ' (' + cnt[g] + ')'}</button>`).join('') +
      (nErr ? `<button data-g="ERROR" class="errchip${CHIP === 'ERROR' ? ' on' : ''}">⚠ ERROR Adresse (${nErr})</button>` : '') +
      (nNote ? `<button data-g="NOTE" class="notechip${CHIP === 'NOTE' ? ' on' : ''}">📝 Kundenhinweis (${nNote})</button>` : '');
    $('#ko-chips').querySelectorAll('button').forEach(b => b.onclick = () => { CHIP = b.dataset.g; buildChips(); render(); });
  }

  function extCell(o) {
    const ext = String(o._ext || '');
    const amz = o.statusId == 5.1 && /amazon/i.test(o._ref) && /^\d{3}-\d{7}-\d{7}$/.test(ext);
    if (!amz) return esc(ext.slice(0, 24));
    const b2b = /b2b/i.test(o._ref);
    return `<a class="ext${b2b ? ' b2b' : ''}" href="https://sellercentral.amazon.de/orders-v3/order/${esc(ext)}" target="_blank" rel="noopener" title="In Seller Central öffnen">${esc(ext)} ↗</a>`;
  }
  function itemLine(i) {
    const raw = dec(i.orderItemName);
    const n = raw.replace(/^\s*BUNDLE\s*/i, '').replace(/\[[^\]]*\]\s*/g, '').trim();
    const bundle = /^\s*BUNDLE/i.test(raw) || i.typeId == 2;
    const nr = VNUM[i.itemVariationId] || (raw.match(/\[([^\]]*)\]/) || [])[1] || '';
    if (!(i.itemVariationId > 0)) return `<div class="it neg">${i.quantity}× ${esc(n.slice(0, 70))} · ${eur(i.amounts && i.amounts[0] && i.amounts[0].priceGross * i.quantity)}</div>`;
    return `<div class="it"><b>${i.quantity}×</b> ${bundle ? '<b>Set</b> ' : ''}<b>${esc(nr)}</b> · ${esc(n.slice(0, 60))}${i.attributeValues ? ' · <i>' + esc(i.attributeValues) + '</i>' : ''}</div>`;
  }

  /* ---------- Pickliste für „Freigabe Versand“: genau die angezeigten Aufträge, Artikel je SKU zusammengezählt, nach Gruppen ---------- */
  function pickList() {
    const os = SHOWN[5] || [];
    if (!os.length) return alert('In „Freigabe Versand“ sind keine Aufträge.');
    const P = {};
    os.forEach(o => {
      const hasParts = o._items.some(i => i.typeId == 3);
      o._items.forEach(i => {
        if (!(i.itemVariationId > 0)) return;
        if (hasParts && (i.typeId == 2 || /^\s*BUNDLE/i.test(dec(i.orderItemName)))) return; // Set: die Einzelteile werden gepickt
        const vid = i.itemVariationId, k = String(vid);
        const name = dec(i.orderItemName).replace(/^\s*BUNDLE\s*/i, '').replace(/\[[^\]]*\]\s*/g, '').trim();
        const e = P[k] || (P[k] = { sku: VNUM[vid] || (dec(i.orderItemName).match(/\[([^\]]*)\]/) || [])[1] || String(vid), name, grp: VGROUP[vid] || 'Sonstige', qty: 0, orders: new Set(), attr: i.attributeValues || '' });
        e.qty += Number(i.quantity) || 0; e.orders.add(o.id);
      });
    });
    const all = Object.values(P);
    const grs = ORDER.filter(g => all.some(e => e.grp === g)).concat([...new Set(all.map(e => e.grp))].filter(g => !ORDER.includes(g)));
    const now = new Date(), stamp = now.toLocaleDateString('de-DE') + ' ' + now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const tot = all.reduce((s, e) => s + e.qty, 0);
    const body = grs.map(g => {
      const list = all.filter(e => e.grp === g).sort((a, b) => String(a.sku).localeCompare(String(b.sku), 'de', { numeric: true }));
      return `<h2>${esc(g)} <span>${list.length} Artikel · ${list.reduce((s, e) => s + e.qty, 0)} Stück</span></h2><table><thead><tr><th class="c"></th><th class="q">Menge</th><th>SKU</th><th>Bezeichnung</th><th class="a">Aufträge</th></tr></thead><tbody>` +
        list.map(e => `<tr><td class="c">☐</td><td class="q">${e.qty}×</td><td class="s">${esc(e.sku)}</td><td class="n">${esc(e.name)}${e.attr ? ' · <i>' + esc(e.attr) + '</i>' : ''}</td><td class="a">${e.orders.size}</td></tr>`).join('') + '</tbody></table>';
    }).join('');
    const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Pickliste Freigabe Versand ${esc(stamp)}</title><style>
@page{size:A4;margin:12mm}
body{font:13px/1.3 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#000;margin:0 auto;max-width:190mm}
.top{display:flex;align-items:baseline;gap:14px;border-bottom:3px solid #000;padding-bottom:6px;margin-bottom:4px}
.top h1{font-size:22px;margin:0}.top .m{font-size:14px}
.bar{margin:10px 0}.bar button{font-size:15px;padding:6px 16px;cursor:pointer}
h2{font-size:17px;margin:16px 0 4px;padding:4px 8px;background:#000;color:#fff;break-after:avoid}h2 span{font-weight:400;font-size:13px;margin-left:10px}
table{width:100%;border-collapse:collapse;break-inside:auto}tr{break-inside:avoid}
th{text-align:left;font-size:11px;color:#444;border-bottom:1px solid #000;padding:2px 6px}
td{border-bottom:1px solid #bbb;padding:6px;vertical-align:middle}
td.c{font-size:22px;width:26px;text-align:center}
td.q,th.q{width:70px;text-align:right}td.q{font-size:22px;font-weight:800;white-space:nowrap}
td.s{font-size:20px;font-weight:800;white-space:nowrap;letter-spacing:.3px}
td.n{font-size:12px}td.a,th.a{width:58px;text-align:center;font-size:12px;color:#333}
@media print{.bar{display:none}h2{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="top"><h1>🧾 Pickliste – Freigabe Versand</h1><span class="m">${esc(stamp)} · <b>${os.length} Aufträge</b> · <b>${tot} Stück</b> · ${all.length} SKUs</span></div>
<div class="bar"><button onclick="print()">🖨 Drucken</button></div>${body}</body></html>`;
    const w = window.open('', '_blank');
    if (!w) return alert('Popup wurde blockiert – bitte Popups für Plenty erlauben.');
    w.document.open(); w.document.write(html); w.document.close();
  }
  // Zurückgestellte Aufträge: Datum aus der Notiz lesen; ist das Datum erreicht → automatisch zurück in den alten Block
  async function loadHolds() {
    const hs = ORDERS.filter(o => o.statusId == HOLD_ST);
    if (!hs.length) return;
    await Promise.all(hs.map(async o => {
      try {
        const j = await api('/rest/comments/order/' + o.id); const list = (Array.isArray(j) ? j : j.entries || []).sort((a, b) => b.id - a.id);
        const c = list.find(c => HOLD_RE.test(String(c.text || '').replace(/<[^>]+>/g, ' ')));
        if (c) { const m = String(c.text).replace(/<[^>]+>/g, ' ').match(HOLD_RE); o._hold = { iso: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, d: `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[3]}`, prev: Number(m[4]) || 5, text: String(c.text).replace(/<[^>]+>/g, ' ').trim() }; }
      } catch (e) {}
    }));
    const today = ymd(new Date());
    const due = hs.filter(o => o._hold && o._hold.iso <= today);
    for (const o of due) {
      try {
        const to = 5; // nach dem Datum immer direkt in „Freigabe Versand“
        await api('/rest/orders/' + o.id, { method: 'PUT', body: JSON.stringify({ statusId: to }) });
        o.statusId = to; o._released = o._hold.d;
        await addNote(o.id, `▶ Zurückstellung beendet (Versand ab ${o._hold.d}) – automatisch wieder freigegeben`);
      } catch (e) {}
    }
    render();
    if (due.length) stat(`▶ ${due.length} zurückgestellte${due.length === 1 ? 'r Auftrag' : ' Aufträge'} ist wieder freigegeben (Datum erreicht): ${due.map(o => o.id).join(', ')}`);
  }
  let ME = null;
  async function addNote(id, text) { if (!ME) ME = await api('/rest/users/me'); return api('/rest/comments', { method: 'POST', body: JSON.stringify({ referenceType: 'order', referenceValue: id, text, isVisibleForContact: false, userId: ME.id }) }); }
  async function holdOrders() {
    const ids = [...SEL]; if (!ids.length) return stat('Bitte erst Aufträge markieren.');
    const def = new Date(); def.setDate(def.getDate() + 14);
    const inp = prompt(`Versand erst ab welchem Datum? (TT.MM.JJJJ)\n\n${ids.length} markierte${ids.length === 1 ? 'r Auftrag' : ' Aufträge'}: ${ids.join(', ')}`, '04.01.' + (new Date().getFullYear() + 1));
    if (inp == null) return;
    const m = inp.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/); if (!m) return alert('Datum bitte als TT.MM.JJJJ eingeben, z. B. 04.01.2027');
    const y = m[3].length === 2 ? '20' + m[3] : m[3], d = `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}.${y}`, iso = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (iso <= ymd(new Date())) return alert('Das Datum muss in der Zukunft liegen.');
    const why = prompt('Grund (optional, steht in der Notiz):', 'Kundenwunsch – Lager beim Kunden geschlossen');
    if (why == null) return;
    setBusy(true, 'Stelle zurück'); let ok = 0; const errs = [];
    for (const id of ids) {
      const o = ORDERS.find(x => x.id == id); if (!o) continue;
      const prev = o.statusId == HOLD_ST ? (o._hold && o._hold.prev) || 5 : o.statusId;
      try {
        await addNote(id, `⏸ Versand ab ${d}${why.trim() ? ' – ' + why.trim() : ''} · vorher Status ${prev}`);
        if (o.statusId != HOLD_ST) await api('/rest/orders/' + id, { method: 'PUT', body: JSON.stringify({ statusId: HOLD_ST }) });
        o.statusId = HOLD_ST; o._hold = { iso, d, prev, text: why }; ok++;
      } catch (e) { errs.push(id + ': ' + e.message); }
    }
    SEL.clear(); setBusy(false); buildChips(); render();
    stat(`⏸ ${ok} zurückgestellt bis ${d}` + (errs.length ? ` · ✖ ${errs.join(' | ')}` : ''));
  }
  let SHOWN = {}; // je Block die gerade angezeigten Aufträge (für die Pickliste)
  function render() {
    const q = $('#ko-q').value.trim().toLowerCase();
    const parts = q ? q.split(',').map(s => s.trim()).filter(Boolean) : [];
    const html = BLOCKS.map(b => {
      let os = ORDERS.filter(o => o.statusId == b.id);
      os = os.filter(kanOk);
      if (CHIP === 'ERROR') os = os.filter(o => o._err && o._err.e.length); else if (CHIP === 'NOTE') os = os.filter(o => o._notes && o._notes.length); else if (CHIP !== 'Alle') os = os.filter(o => o._grp === CHIP);
      if (parts.length) os = os.filter(o => parts.some(p => o._txt.includes(p)));
      SHOWN[b.id] = os;
      const folded = FOLD[b.id];
      let body = '';
      if (!folded) {
        if (!os.length) body = '<div class="empty">keine Aufträge</div>';
        else {
          const grs = ORDER.filter(g => os.some(o => o._grp === g));
          body = `<table><thead><tr><th style="width:22px">${b.id == HOLD_ST ? '' : `<input type="checkbox" class="chk" data-all="${b.id}">`}</th><th>Auftrag</th><th>Extern</th><th>Lieferadresse</th><th>Betrag</th><th>Herkunft</th><th>Versand</th><th title="Rechnung / Lieferschein">Druck</th><th>Artikel</th></tr></thead><tbody>` +
            grs.map(g => {
              const list = os.filter(o => o._grp === g).sort((a, c) => b.id == HOLD_ST ? String((a._hold || {}).iso || '9').localeCompare(String((c._hold || {}).iso || '9')) : String(a._date).localeCompare(String(c._date)));
              return `<tr class="grp"><td>${b.id == HOLD_ST ? '' : `<input type="checkbox" class="chk" data-grp="${esc(g)}" data-b="${b.id}">`}</td><td colspan="8">${esc(g)} <small style="font-weight:400">(${list.length} Aufträge · ${list.reduce((s, o) => s + o._qty, 0)} Artikel)</small></td></tr>` +
                list.map(o => `<tr class="${o.statusId == HOLD_ST ? 'oh' : 'o'}${SEL.has(o.id) ? ' sel' : ''}${o._err.e.length ? ' bad' : ''}" data-id="${o.id}">${o.statusId == HOLD_ST ? '<td title="Zurückgestellt – zum Freigeben bitte den Auftrag in Plenty öffnen">🔒</td>' : `<td><input type="checkbox" class="chk oc" ${SEL.has(o.id) ? 'checked' : ''}></td>`}
                  <td class="nw"><a class="oid" href="/plenty/terra/order/order-ui/${o.id}" target="_blank" rel="noopener" title="Auftrag in Plenty öffnen">${o.id}</a>${typeHtml(o)}${o._hold && o.statusId == HOLD_ST ? `<div class="holdb" title="${esc(o._hold.text || '')}">⏸ Versand ab ${esc(o._hold.d)}</div>` : o.statusId == HOLD_ST ? '<div class="holdb">⏸ ohne Datum</div>' : ''}${o._released ? `<div class="relb">▶ wieder freigegeben (war bis ${esc(o._released)})</div>` : ''}</td>
                  <td class="nw">${extCell(o)}</td>
                  <td class="adr"><button class="ed" title="Lieferadresse bearbeiten">✎</button>${o._err.e.length ? `<div class="aerr">ERROR: ${esc(o._err.e.join(' · '))}</div>` : ''}${o._err.w.length ? `<div class="awarn">⚠ ${esc(o._err.w.join(' · '))}</div>` : ''}${o._po ? `<div class="po" title="PO-Nummer stand in der Lieferadresse – Amazon druckt sie auf die Rechnung">✂ PO entfernt: ${esc(o._po)}</div>` : ''}${o._firmfix ? `<div class="po" title="Firmenname stand in Vor-/Nachname – in Plenty ins Firmenfeld verschoben">🏢 ${esc(o._firmfix)} korrigiert</div>` : ''}${o._hnfix ? `<div class="po" title="Hausnummer stand an der falschen Stelle – in Plenty korrigiert">🏠 ${esc(o._hnfix)} korrigiert</div>` : ''}<div style="font-weight:600">${esc(o._name)}</div><div class="it">${esc(o._addr)}</div>${o._land ? `<div class="it ab">🌍 ${esc(o._land)}</div>${!o._invoice ? vatHtml(o) : ''}` : ''}${o._invoice ? `<div class="it">✉ ${esc(o._mail || '– keine E-Mail –')}</div><div class="it${o._vat ? '' : ' red'}">USt-ID: ${esc(o._vat || '– fehlt –')}</div>` : ''}${o._bill ? `<div class="it neg">RE: ${esc(o._bill)}</div>` : ''}${noteHtml(o)}</td>
                  <td class="r">${OTYPE[o.typeId] && !Number(o._sum) ? `<span class="sm" title="${OTYPE[o.typeId]} – ohne Berechnung">${OTYPE[o.typeId]}<br>0,00 €</span>` : eur(o._sum)}</td>
                  <td class="nw">${esc(o._ref)}${o._invoice ? '<div class="red">Rechnung</div>' : ''}</td>
                  <td class="nw"><select class="shp${SHIP[o._shipId] === 'Warenpost' ? ' wp' : ''}">${Object.entries(SHIP).map(([id, n]) => `<option value="${id}"${id === o._shipId ? ' selected' : ''}>${esc(o._abroad ? (n === 'Warenpost' ? 'Warenpost International' : /^Paket/i.test(n) ? 'Paket International' : n) : n)}</option>`).join('')}${SHIP[o._shipId] ? '' : `<option selected value="">– ${esc(o._shipId || 'keins')} –</option>`}</select>${autoHtml(o)}</td>
                  <td class="nw">${/amazon|otto/i.test(o._ref) ? '<span class="nodoc" title="Rechnung erstellt der Marktplatz">–</span>' : '<button class="doc" data-doc="invoice" title="Rechnung öffnen/erstellen">R</button>'}<button class="doc" data-doc="delivery_note" title="Lieferschein öffnen/erstellen">L</button></td>
                  <td>${o._items.map(itemLine).join('')}</td></tr>`).join('');
            }).join('') + '</tbody></table>';
        }
      }
      return `<div class="blk"><h2 data-fold="${b.id}" style="background:${b.color}">${folded ? '▸' : '▾'} ${esc(b.name)} <small>(${os.length})</small>${b.id === 5 && os.length ? '<button class="pick" title="Pickliste: alle Artikel aus „Freigabe Versand“ zusammengezählt, nach Gruppen">🧾 Pickliste</button>' : ''}</h2>${body}</div>`;
    }).join('');
    $('#ko-wrap').innerHTML = html;
    wire(); count();
  }

  function count() {
    $('#ko-n').textContent = SEL.size;
    root.querySelectorAll('header button[data-to],#ko-hold,#ko-shipbtns button').forEach(b => b.disabled = !SEL.size);
  }
  function wire() {
    const rows = [...root.querySelectorAll('tr.o')];
    rows.forEach((tr, idx) => {
      const id = +tr.dataset.id, cb = tr.querySelector('.oc');
      const set = on => { on ? SEL.add(id) : SEL.delete(id); tr.classList.toggle('sel', on); cb.checked = on; };
      tr.onclick = e => {
        if (e.target.tagName === 'A') return;
        const on = e.target === cb ? cb.checked : !SEL.has(id);
        if (e.shiftKey && lastClick !== null) {
          const [a, c] = [Math.min(lastClick, idx), Math.max(lastClick, idx)];
          rows.slice(a, c + 1).forEach(r => { const rid = +r.dataset.id; on ? SEL.add(rid) : SEL.delete(rid); r.classList.toggle('sel', on); r.querySelector('.oc').checked = on; });
        } else set(on);
        lastClick = idx; count();
      };
    });
    root.querySelectorAll('button.doc').forEach(b => b.onclick = e => { e.stopPropagation(); openDoc(+b.closest('tr').dataset.id, b.dataset.doc, b); });
    root.querySelectorAll('button.ed').forEach(b => b.onclick = e => { e.stopPropagation(); editAddr(ORDERS.find(o => o.id == b.closest('tr').dataset.id)); });
    root.querySelectorAll('select.shp').forEach(sel => { sel.onclick = e => e.stopPropagation(); sel.onchange = () => setShip(+sel.closest('tr').dataset.id, sel.value, sel); });
    root.querySelectorAll('input[data-grp]').forEach(cb => cb.onchange = () => {
      let tr = cb.closest('tr').nextElementSibling;
      while (tr && tr.classList.contains('o')) { const id = +tr.dataset.id; cb.checked ? SEL.add(id) : SEL.delete(id); tr.classList.toggle('sel', cb.checked); tr.querySelector('.oc').checked = cb.checked; tr = tr.nextElementSibling; }
      count();
    });
    root.querySelectorAll('input[data-all]').forEach(cb => cb.onchange = () => {
      cb.closest('table').querySelectorAll('tr.o').forEach(tr => { const id = +tr.dataset.id; cb.checked ? SEL.add(id) : SEL.delete(id); tr.classList.toggle('sel', cb.checked); tr.querySelector('.oc').checked = cb.checked; });
      cb.closest('table').querySelectorAll('input[data-grp]').forEach(g => g.checked = cb.checked);
      count();
    });
    root.querySelectorAll('h2 button.pick').forEach(b => b.onclick = e => { e.stopPropagation(); pickList(); });
    root.querySelectorAll('h2[data-fold]').forEach(h => h.onclick = () => { const k = h.dataset.fold; FOLD[k] = !FOLD[k]; try { localStorage.koFold = JSON.stringify(FOLD); } catch (e) {} render(); });
  }

  // Rechnung / Lieferschein: vorhandenes Dokument öffnen, sonst in Plenty erzeugen und öffnen
  async function findDocs(id, type) {
    const j = await api('/rest/orders/documents/find?orderId=' + id + '&type=' + type);
    return (j.entries || []).filter(d => d.type === type).sort((a, b) => b.id - a.id);
  }
  async function findDoc(id, type) { return (await findDocs(id, type))[0]; }
  // E-Rechnung: zu einer Rechnungsnummer kann es PDF und XML geben (Vorlage PDF/A3 + Factur-X) oder nur XML
  const isXml = d => /\.xml$/i.test((d && d.path) || '');
  // ZUGFeRD/Factur-X: XML steckt in der PDF/A-3 (EmbeddedFile) → für den separaten Download herausholen
  async function pdfXml(buf) {
    try {
      const u8 = new Uint8Array(buf), t = new TextDecoder('latin1').decode(u8);
      const m = /\/Type\s*\/EmbeddedFile[^>]*?\/Length\s+(\d+)[^>]*>>\s*stream\r?\n/.exec(t) || /\/Length\s+(\d+)[^>]*\/Type\s*\/EmbeddedFile[^>]*>>\s*stream\r?\n/.exec(t);
      if (!m) return null;
      const s = m.index + m[0].length, data = u8.slice(s, s + Number(m[1]));
      const head = t.slice(Math.max(0, t.lastIndexOf('obj', m.index)), s);
      if (!/FlateDecode/.test(head)) return new TextDecoder().decode(data);
      const ds = new DecompressionStream('deflate'); const w = ds.writable.getWriter(); w.write(data); w.close();
      const x = await new Response(ds.readable).text();
      return /<rsm:CrossIndustryInvoice|<\?xml/.test(x) ? x : null;
    } catch (e) { return null; }
  }


  // Rechnung per E-Mail: Plenty-Vorlage „Rechnung“ (-60) + bei E-Rechnung die XML als eigener Anhang
  async function sendInvoiceMail(orderId) {
    const pv = await api(`/rest/mail_templates/email_service/loadPreview/-60?accountType=webstore&loadAttachments=true&contacts=&orders=${orderId}&emails=&lang=de&receiver=0`);
    const pdfs = (pv.attachments || []).filter(a => /pdf/i.test(a.contentType || '') || /\.pdf$/i.test(a.name || ''));
    if (!pdfs.length) throw new Error('Rechnungs-PDF fehlt – erst Rechnung erstellen');
    const atts = [...pv.attachments];
    for (const a of pdfs) {
      const bin = atob(a.body || ''); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const x = await pdfXml(u8.buffer);
      if (x) { const xb = new TextEncoder().encode(x); let s = ''; for (let i = 0; i < xb.length; i++) s += String.fromCharCode(xb[i]); atts.push({ name: String(a.name || 'Rechnung.pdf').replace(/\.pdf$/i, '.xml'), body: btoa(s), size: xb.length, contentType: 'application/xml' }); }
    }
    const isE = atts.length > pv.attachments.length;
    // Mailtext bei E-Rechnung anpassen: XML + zusätzliche PDF erwähnen
    let body = pv.body || '', subject = pv.subject || '';
    if (isE) {
      const etxt = 'im Anhang als E-Rechnung im XML-Format (ZUGFeRD / Factur-X) und zusätzlich als PDF zur Ansicht.';
      if (/finden Sie im Anhang dieser E-Mail\./.test(body)) body = body.replace(/finden Sie im Anhang dieser E-Mail\./, 'erhalten Sie ' + etxt);
      else body = body.replace(/(Bei Fragen)/, 'Ihre Rechnung erhalten Sie ' + etxt + '<br><br>$1');
      subject = /Rechnung/.test(subject) ? subject.replace(/Rechnung/, 'E-Rechnung (XML + PDF)') : subject + ' – E-Rechnung (XML + PDF)';
    }
    const def = (pv.to || []).map(x => x.email || x.address).filter(Boolean).join(', ');
    const inp = prompt(`Rechnung ${isE ? '(E-Rechnung: PDF + XML)' : '(PDF)'} für Auftrag ${orderId} senden an:\n(mehrere Adressen mit Komma)`, def);
    if (inp === null) return null;
    const list = inp.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
    if (!list.length || list.some(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) throw new Error('Ungültige E-Mail-Adresse');
    const accs = await api('/rest/mail_templates/email_service/accounts?accountType=webstore');
    const al = Array.isArray(accs) ? accs : (accs.entries || Object.values(accs || {}));
    const account = al.find(x => x.id === pv.clientId) || al[0];
    if (!account) throw new Error('Kein E-Mail-Konto gefunden');
    const old = pv.to || [];
    const to = list.map(e => { const o = old.find(x => (x.email || x.address || '').toLowerCase() === e.toLowerCase()); return { email: e, address: e, name: o ? o.name || '' : '' }; });
    const r = await api('/rest/mail_templates/email_service/sendPreview', { method: 'POST', body: JSON.stringify({ account, to, cc: pv.cc || [], bcc: pv.bcc || [], replyTo: pv.replyTo || [], subject, body, attachments: atts, orders: [orderId], templateId: -60 }) });
    if (!(r && (r.success === 1 || r.success === true))) throw new Error((r && r.message) || 'E-Mail konnte nicht gesendet werden');
    return { to: list.join(', '), isE };
  }
  function addSendBtn(container, orderId, setMsg) {
    const b = document.createElement('button'); b.textContent = '✉ Rechnung senden'; b.style.background = '#d68a00';
    b.onclick = async () => { b.disabled = true; try { const r = await sendInvoiceMail(orderId); if (r) setMsg('✔ gesendet an ' + r.to + (r.isE ? ' (PDF + XML)' : ' (PDF)'), false); } catch (e) { setMsg('✖ ' + e.message, true); } b.disabled = false; };
    container.prepend(b);
  }
  function pdfModal(title) {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box pdf"><div class="ph"><h3>${esc(title)}</h3><span class="pst">wird geladen …</span><span style="margin-left:auto;display:flex;gap:8px"><button data-p disabled>🖨 Drucken</button><a data-dl class="btnl" style="display:none">⬇ Download</a><button class="sec" data-x>✕ Schließen</button></span></div><iframe></iframe></div>`;
    root.querySelector('#ko').appendChild(m);
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.onclick = e => { if (e.target === m) m.remove(); };
    return m;
  }
  async function openDoc(id, type, btn) {
    const label = type === 'invoice' ? 'Rechnung' : 'Lieferschein';
    const o = ORDERS.find(x => x.id == id);
    btn.className = 'doc busy';
    let m = null;
    try {
      let d = await findDoc(id, type);
      if (type === 'invoice' && o && /amazon|otto/i.test(o._ref)) { btn.className = 'doc'; stat('Keine Rechnung: ' + o._ref + ' erstellt die Rechnung selbst.'); return; }
      m = pdfModal(`${label} · Auftrag ${id}`);
      const st = t => m.querySelector('.pst').textContent = t;
      if (!d || d.status === 'pending') {
        if (!d) {
          st('wird in Plenty erstellt …');
          // Freitext aus „Neuer Auftrag“ (Kommentar „Dokumenttext: …“, der neueste zählt) aufs Dokument
          let body = {};
          try { const j = await api('/rest/comments/order/' + id); const dt = (Array.isArray(j) ? j : j.entries || []).filter(c => /^Dokumenttext: /.test(c.text || '')).sort((a, b) => b.id - a.id)[0]; if (dt) { const t = dt.text.replace(/^Dokumenttext: /, '').trim(); if (t && t !== '(leer)') body = { comment: t }; } } catch (e) {}
          await api('/rest/orders/' + id + '/documents/' + type + '/generate', { method: 'POST', body: JSON.stringify(body) });
        }
        for (let i = 0; i < 30 && !(d && d.status === 'done'); i++) { await new Promise(r => setTimeout(r, 1000)); d = await findDoc(id, type); st('wird erstellt … ' + (i + 1) + ' s'); }
        if (!d || d.status !== 'done') throw new Error(label + ' wurde nicht fertig erstellt' + (d ? ' (Status ' + d.status + ')' : ''));
      }
      // gleiche Rechnungsnummer: PDF zum Ansehen bevorzugen, XML (E-Rechnung) zusätzlich anbieten
      let sib = [d];
      if (type === 'invoice' && d.numberWithPrefix) {
        for (let i = 0; i < 6; i++) {
          sib = (await findDocs(id, type)).filter(x => x.numberWithPrefix === d.numberWithPrefix && x.status === 'done');
          if (sib.some(x => !isXml(x)) || !sib.some(isXml)) break;
          await new Promise(r => setTimeout(r, 1000));
        }
        if (!sib.length) sib = [d];
      }
      const pdfD = sib.find(x => !isXml(x)), xmlD = sib.find(isXml);
      const view = pdfD || d, viewXml = isXml(view);
      const r = await fetch('/rest/documents/' + view.id, { headers: { Authorization: 'Bearer ' + TOKEN } });
      if (!r.ok) throw new Error('Download ' + r.status);
      const buf = await r.arrayBuffer();
      const url = URL.createObjectURL(new Blob([buf], { type: viewXml ? 'text/xml' : 'application/pdf' }));
      const fr = m.querySelector('iframe'); fr.src = url;
      const emb = !viewXml && !xmlD && type === 'invoice' ? await pdfXml(buf) : null;
      st((d.numberWithPrefix ? 'Nr. ' + d.numberWithPrefix : '') + (emb ? ' · E-Rechnung ZUGFeRD (XML in der PDF)' : xmlD ? (pdfD ? ' · E-Rechnung: PDF + XML' : ' · E-Rechnung: nur XML') : ''));
      const pb = m.querySelector('[data-p]'); pb.disabled = viewXml;
      pb.onclick = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { window.open(url, '_blank'); } };
      const base = `${type === 'invoice' ? 'Rechnung' : 'Lieferschein'}_${d.numberWithPrefix || id}`;
      const dl = m.querySelector('[data-dl]'); dl.href = url; dl.download = base + (viewXml ? '.xml' : '.pdf'); dl.textContent = viewXml ? '⬇ XML' : '⬇ PDF'; dl.style.display = '';
      let xblob = emb ? new Blob([emb], { type: 'application/xml' }) : null;
      if (xmlD && pdfD) { const xr = await fetch('/rest/documents/' + xmlD.id, { headers: { Authorization: 'Bearer ' + TOKEN } }); if (xr.ok) xblob = new Blob([await xr.arrayBuffer()], { type: 'application/xml' }); }
      if (xblob) { const a = document.createElement('a'); a.className = 'btnl'; a.style.background = '#5b3fa8'; a.href = URL.createObjectURL(xblob); a.download = base + '.xml'; a.textContent = '⬇ XML (E-Rechnung)'; dl.after(a); }
      if (type === 'invoice') addSendBtn(pb.parentNode, id, (t, bad) => { const e = m.querySelector('.pst'); e.textContent = t; e.style.color = bad ? '#c00000' : '#1f7a4d'; });
      btn.className = 'doc has'; btn.title = label + ' ' + (d.numberWithPrefix || '') + ' öffnen';
      stat(`✔ ${label} ${d.numberWithPrefix || ''} für ${id}`);
    } catch (e) {
      btn.className = 'doc err'; stat(`✖ ${label} ${id}: ${e.message}`);
      if (m) { m.querySelector('.pst').textContent = '✖ ' + e.message; m.querySelector('.pst').style.color = '#c00000'; }
    }
  }
  function editAddr(o) {
    if (!o) return;
    const a = o._dA || {};
    const F = [['name1', 'Firma (Name 1)', 50], ['name2', 'Vorname', 50], ['name3', 'Nachname', 50], ['name4', 'Namenszusatz', 50],
      ['address1', 'Straße', 50], ['address2', 'Hausnummer', 10], ['address3', 'Adresszusatz', 50], ['address4', 'Adresse 4', 50]];
    const inp = ([k, l, max]) => `<label>${esc(l)} <span class="cnt" data-c="${k}"></span></label><input data-k="${k}" data-max="${max}" value="${esc(a[k] || '')}">`;
    const ctry = Object.entries(CTRY).map(([id, iso]) => [id, CNAME(iso) + ' (' + iso + ')']).sort((x, y) => x[1].localeCompare(y[1], 'de'));
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box"><h3>${o.id} | Lieferung${o._bA && o._bA.id === a.id ? ' <small style="font-weight:400;color:#888">(gleiche Adresse wie Rechnung)</small>' : ''}</h3>
      ${F.slice(0, 5).map(inp).join('')}
      <div class="two"><div>${inp(F[5])}</div><div>${inp(F[6])}</div></div>${inp(F[7])}
      <div class="two"><div><label>Postleitzahl</label><input data-k="postalCode" value="${esc(a.postalCode || '')}"></div><div><label>Ort <span class="cnt" data-c="town"></span></label><input data-k="town" data-max="40" value="${esc(a.town || '')}"></div></div>
      <label>Land</label><select data-k="countryId">${ctry.map(([id, n]) => `<option value="${id}"${id == a.countryId ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <div class="msg"></div>
      <div class="act"><button class="sec" data-x>Abbrechen</button><button data-save>💾 Speichern</button></div></div>`;
    root.querySelector('#ko').appendChild(m);
    const upd = () => m.querySelectorAll('input[data-max]').forEach(i => { const n = i.value.length, mx = +i.dataset.max; i.classList.toggle('bad', n > mx); const c = m.querySelector(`[data-c="${i.dataset.k}"]`); if (c) c.textContent = n ? n + '/' + mx : ''; });
    m.querySelectorAll('input').forEach(i => i.oninput = upd); upd();
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.onclick = e => { if (e.target === m) m.remove(); };
    m.querySelector('[data-save]').onclick = async () => {
      const body = {}; let changed = false;
      m.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k, v = k === 'countryId' ? Number(i.value) : i.value.trim(); if (String(a[k] ?? '') !== String(v)) changed = true; body[k] = v; });
      const msg = m.querySelector('.msg');
      if (!changed) { m.remove(); return; }
      msg.textContent = 'Speichere …'; msg.style.color = '#555';
      try {
        await api('/rest/accounts/addresses/' + a.id, { method: 'PUT', body: JSON.stringify(body) });
        (o.addresses || []).filter(x => x.id === a.id).forEach(x => Object.assign(x, body));
        deriveAddr(o); o._err = addrIssues(o);
        m.remove(); buildChips(); render(); stat(`✔ ${o.id}: Adresse gespeichert`);
      } catch (e) { msg.textContent = '✖ ' + e.message; msg.style.color = '#c00000'; }
    };
  }
  async function setShip(id, profile, sel, auto) {
    const o = ORDERS.find(x => x.id == id); if (!o || !profile) return false;
    if (!auto) { MANUAL[id] = Date.now(); saveManual(); o._autoSet = false; }
    if (sel) sel.className = 'shp saving';
    try {
      await api('/rest/orders/' + id, { method: 'PUT', body: JSON.stringify({ properties: [{ typeId: 2, value: String(profile) }] }) });
      o._shipId = String(profile);
      if (sel) { sel.className = 'shp ok' + (SHIP[profile] === 'Warenpost' ? ' wp' : ''); setTimeout(() => sel.className = 'shp' + (SHIP[profile] === 'Warenpost' ? ' wp' : ''), 900); }
      stat(`✔ ${id}: Versand → ${SHIP[profile]}`); return true;
    } catch (e) { if (sel) sel.className = 'shp err'; stat(`✖ ${id}: ${e.message}`); return false; }
  }
  function buildShipBtns() {
    $('#ko-shipbtns').innerHTML = Object.entries(SHIP).map(([id, n]) => `<button class="sec" data-ship="${id}" style="margin-left:4px">${esc(n)}</button>`).join('');
    $('#ko-shipbtns').querySelectorAll('button').forEach(b => b.onclick = async () => {
      if (!SEL.size) return stat('⚠ Erst Aufträge markieren.');
      let ok = 0; const ids = [...SEL];
      for (const id of ids) { stat(`Versand ${ok + 1}/${ids.length} …`); if (await setShip(id, b.dataset.ship)) ok++; }
      render(); stat(`✔ ${ok}/${ids.length} Aufträge auf ${SHIP[b.dataset.ship]} gesetzt`);
    });
  }
  // Läuft gerade eine Verschiebung? Dann Neu laden / weitere Aktionen sperren
  let BUSY = false;
  function setBusy(on, txt) {
    BUSY = on;
    root.querySelectorAll('header button').forEach(b => { if (on) { b.dataset.wasDis = b.disabled ? '1' : ''; b.disabled = true; } else { b.disabled = b.dataset.wasDis === '1'; } });
    if (!on) count();
    let ov = $('#ko-busy');
    if (on) {
      if (!ov) { ov = document.createElement('div'); ov.id = 'ko-busy'; ov.innerHTML = '<div class="bx"><div class="sp"></div><div class="t1"></div><div class="t2"></div><div class="pb"><i></i></div><div class="t3">Bitte warten – nicht neu laden</div></div>'; $('#ko').appendChild(ov); }
      busyText(txt || 'Bitte warten …', '', 0);
    } else if (ov) ov.remove();
  }
  function busyText(t1, t2, pct) {
    const ov = $('#ko-busy'); if (!ov) return;
    ov.querySelector('.t1').textContent = t1; ov.querySelector('.t2').textContent = t2 || '';
    ov.querySelector('.pb i').style.width = Math.round((pct || 0) * 100) + '%';
  }
  window.addEventListener('beforeunload', e => { if (BUSY) { e.preventDefault(); e.returnValue = ''; } });
  async function move(ids, to, undoable = true) {
    if (BUSY) return;
    const name = (BLOCKS.find(b => b.id == to) || {}).name || to;
    const todo = ids.map(id => ORDERS.find(x => x.id == id)).filter(o => o && o.statusId != to);
    const prev = []; let ok = 0, done = 0; const errs = [];
    setBusy(true, `Verschiebe nach „${name}“`); busyText(`Verschiebe nach „${name}“`, `0 / ${todo.length}`, 0);
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const o = todo[i++]; const from = o.statusId;
        try { await api('/rest/orders/' + o.id, { method: 'PUT', body: JSON.stringify({ statusId: to }) }); prev.push({ id: o.id, from }); o.statusId = to; ok++; }
        catch (e) { errs.push(o.id + ': ' + e.message); }
        done++; busyText(`Verschiebe nach „${name}“`, `${done} / ${todo.length}`, done / todo.length);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    if (undoable && prev.length) LAST = prev;
    SEL.clear(); setBusy(false); buildChips(); render();
    stat(`✔ ${ok} Auftrag/Aufträge nach „${name}“ geschoben` + (errs.length ? ` · ✖ ${errs.length} Fehler: ${errs.slice(0, 3).join(' | ')}` : ''));
  }
  root.querySelectorAll('header button[data-to]').forEach(b => b.onclick = () => {
    if (!SEL.size) return;
    const to = Number(b.dataset.to);
    if (SEL.size > 20 && !confirm(`${SEL.size} Aufträge verschieben?`)) return;
    move([...SEL], to).catch(e => stat('✖ ' + e.message));
  });
  $('#ko-undo').onclick = async () => {
    if (BUSY) return;
    if (!LAST) return stat('Nichts rückgängig zu machen.');
    const l = LAST; LAST = null; let ok = 0;
    setBusy(true, 'Schiebe zurück'); let dn = 0;
    for (const p of l) { busyText('Schiebe zurück', `${++dn} / ${l.length}`, dn / l.length); try { await api('/rest/orders/' + p.id, { method: 'PUT', body: JSON.stringify({ statusId: p.from }) }); const o = ORDERS.find(x => x.id == p.id); if (o) o.statusId = p.from; ok++; } catch (e) {} }
    setBusy(false); buildChips(); render(); stat(`↶ ${ok} Auftrag/Aufträge zurückgeschoben`);
  };
  $('#ko-none').onclick = () => { SEL.clear(); render(); };
  // Neu laden = Zwischenspeicher (Versand-/Zahlungsarten, Artikelgruppen, Notizen) leeren und alles frisch holen
  $('#ko-hold').onclick = () => { if (!BUSY) holdOrders().catch(e => { setBusy(false); stat('✖ ' + e.message); }); };
  $('#ko-auto').onclick = async () => { if (BUSY) return; (SEL.size ? [...SEL] : []).forEach(id => delete MANUAL[id]); saveManual(); ORDERS.forEach(o => o._auto = decideShip(o)); await autoShip(); render(); };
  $('#ko-reload').onclick = () => { if (BUSY) return stat('⏳ Erst warten, bis das Verschieben fertig ist.'); ['koMeta', 'koVG2', 'koVG3', 'koNotes', 'koVat'].forEach(k => { try { localStorage.removeItem(k); } catch (e) {} }); location.reload(); };
  let tmr; $('#ko-q').oninput = () => { clearTimeout(tmr); tmr = setTimeout(render, 250); };
  load().catch(e => info('Fehler beim Laden: ' + e.message));
})();
