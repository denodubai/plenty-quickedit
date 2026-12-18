/* Keycoon – Reiter „Auftragssuche“ (v0.7.2, 14.12.2026)
   Alte und neue Aufträge schnell finden und Rechnung / Lieferschein direkt öffnen und drucken.
   Suche: Auftrags-Nr., externe Bestell-Nr., Rechnungs-Nr., Kunden-Nr., Name / Firma / E-Mail.
   Filter: Zeitraum, Kanal, Zahlungsart, Status. */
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
    if (!r.ok) throw new Error(r.status + ' ' + ((j.error && j.error.message) || j.message || t.slice(0, 200)));
    return j;
  };
  const arr = x => Array.isArray(x) ? x : Array.isArray(x && x.entries) ? x.entries : Object.values(x || {});
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const dec = s => String(s ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const eur = (n, c) => (Number(n) || 0).toFixed(2).replace('.', ',') + ' ' + (c && c !== 'EUR' ? c : '€');
  const pad = n => String(n).padStart(2, '0');
  const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const deDate = s => s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '';

  const root = document.createElement('div'); window.__QE = root;
  root.innerHTML = `
<style>
#ks{position:fixed;inset:0;z-index:2147483000;background:#f4f6f8;font:13px/1.35 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2a33;display:flex;flex-direction:column}
#ks nav.top{display:flex;gap:4px;padding:6px 12px 0;background:#102a36}
#ks nav.top a{color:#000;text-decoration:none;padding:7px 18px;border-radius:6px 6px 0 0;font-weight:700;background:#87ceeb}
#ks nav.top a:hover{background:#b8e3f5;color:#000}
#ks nav.top a.on{background:#fff;color:#000;box-shadow:inset 0 4px 0 #1e6fd9}
#ks .bar{background:#173f52;color:#fff;padding:10px 12px;display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}
#ks .bar label{display:block;font-size:11px;color:#a9c3cf;margin-bottom:2px}
#ks .bar input,#ks .bar select{padding:7px 8px;border:0;border-radius:5px;font:inherit;font-size:14px}
#ks .bar input.amt{width:105px}
#ks .ps{display:inline-block;border-radius:4px;padding:1px 7px;font-size:12px;font-weight:700;white-space:nowrap}
#ks .ps.unpaid{background:#fde2e1;color:#a4231c}#ks .ps.partlyPaid{background:#fff1cc;color:#8a5a00}#ks .ps.fullyPaid{background:#d8f0e3;color:#1d6b4a}#ks .ps.overpaid{background:#e3e9ff;color:#2a3f9e}
#ks #s-q{width:380px;font-size:15px}
#ks button{padding:7px 14px;border:0;border-radius:5px;background:#2e7d9a;color:#fff;cursor:pointer;font:inherit;font-weight:600}
#ks button.go{background:#2e9a6b;font-size:15px;padding:8px 22px}
#ks button.sec{background:#45606d}
#ks .wrap{flex:1;overflow:auto;padding:10px 12px 30px}
#ks .info{margin:4px 0 8px;font-weight:600;color:#33505e}
#ks table{border-collapse:collapse;width:100%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12);border-radius:6px}
#ks th{background:#dfe6ea;text-align:left;padding:6px;white-space:nowrap;font-weight:600;position:sticky;top:0;z-index:1}
#ks td{padding:6px;border-bottom:1px solid #e6ebee;vertical-align:top}
#ks tr:hover td{background:#f3f9fc}
#ks td.r{text-align:right;white-space:nowrap}#ks td.nw{white-space:nowrap}
#ks .sm{color:#5a717c;font-size:12px}
#ks a.oid{font-weight:700;color:#1d2a33;text-decoration:none;border-bottom:1px dotted #2e7d9a}#ks a.oid:hover{color:#2e7d9a}
#ks button.doc{padding:4px 10px;margin-right:4px;background:#2e7d9a;font-weight:800}
#ks button.doc[data-doc=delivery_note]{background:#24475a}
#ks button.exp{background:none;color:#2e7d9a;border:0;padding:0 6px 0 0;font-size:14px;cursor:pointer}
#ks tr.itrow>td{background:#f4f8fa;padding:6px 10px 10px 34px}#ks table.it{width:auto;min-width:640px;font-size:12.5px;background:#fff;border:1px solid #d5dde1}#ks table.it th{background:#e6ecef;font-size:12px}#ks table.it td,#ks table.it th{padding:4px 8px}#ks table.it tr.ship td{color:#666}
#ks a.trk{font-size:12px;color:#2e7d9a;text-decoration:none;white-space:nowrap}#ks a.trk:hover{text-decoration:underline}
#ks button.doc.mail{background:#d68a00}
#ks .mbox{background:#fff;border-radius:8px;width:min(900px,96vw);max-height:94vh;display:flex;flex-direction:column;padding:14px 18px;gap:8px}
#ks .mbox label{font-size:12px;color:#555;font-weight:600}#ks .mbox input,#ks .mbox select{width:100%;padding:6px 8px;border:1px solid #b9c4ca;border-radius:4px;font:inherit}
#ks .mbox .mbody{border:1px solid #b9c4ca;border-radius:4px;padding:10px;min-height:260px;max-height:48vh;overflow:auto;background:#fff}
#ks .mbox .mbody:focus{outline:2px solid #2e7d9a}#ks .mbox .att{font-size:12px;color:#555}#ks .mbox .mmsg{font-weight:600}
#ks button.doc.busy{background:#d6a100}#ks button.doc.err{background:#c00000}#ks button.doc.has{background:#2e9a6b}
#ks .nodoc{display:inline-block;padding:0 8px;color:#aab}
#ks .chip{display:inline-block;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:700;background:#e6ecef;color:#24475a}
#ks .chip.ok{background:#d8f0e3;color:#1d6b4a}
#ks .chip.gw{background:#ffe6cc;color:#8a3d00}
#ks tr .hold{background:#6b7a86;color:#fff}
#ks tr.acc>td{opacity:.6}
#ks tr.acc>td:first-child{opacity:1}
#ks .chip.e{background:#5b3fa8;color:#fff}
#ks .modal{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:10}
#ks .modal .box{background:#fff;border-radius:8px;width:min(1000px,94vw);height:92vh;display:flex;flex-direction:column;padding:12px 16px}
#ks .modal .ph{display:flex;align-items:center;gap:12px;margin-bottom:8px}#ks .modal h3{margin:0}
#ks .modal .pst{color:#666;font-weight:600}
#ks .modal iframe{flex:1;border:1px solid #d5dde1;border-radius:4px;width:100%}
#ks a.btnl{padding:7px 12px;border-radius:5px;background:#45606d;color:#fff;text-decoration:none;font-weight:600}
#ks .empty{padding:20px;color:#6a7f89;text-align:center;background:#fff;border-radius:6px}
#ks .err{color:#c00000}
</style>
<div id="ks">
 <nav class="top"><a href="index.html?tab=p">Preise</a><a href="index.html?tab=c">Eigenschaften</a><a href="index.html?tab=o">Offene Aufträge</a><a class="on" href="index.html?tab=s">Auftragssuche</a><a href="index.html?tab=n">Neuer Auftrag</a><a href="index.html?tab=l">Lagerbestand</a></nav>
 <div class="bar">
  <div><label>Suche (Auftrags-Nr., Bestell-Nr., Rechnungs-Nr., Kunden-Nr., Name, Firma, E-Mail)</label><input id="s-q" placeholder="leer = alle Aufträge im Zeitraum"></div>
  <div><label>Zeitraum</label><select id="s-time"><option value="0">Heute</option><option value="7">7 Tage</option><option value="30" selected>30 Tage</option><option value="m0">Dieser Monat</option><option value="m1">Letzter Monat</option><option value="m2">Vorletzter Monat</option><option value="90">90 Tage</option><option value="365">1 Jahr</option><option value="-1">Alle</option><option value="c">📅 Eigener Zeitraum …</option></select></div>
  <div id="s-cust" style="display:none"><label>von</label><input id="s-from" type="date"></div><div id="s-cust2" style="display:none"><label>bis</label><input id="s-to" type="date"></div>
  <div><label>Kanal</label><select id="s-ch"><option value="">Alle</option></select></div>
  <div><label>Zahlungsart</label><select id="s-pay"><option value="">Alle</option></select></div>
  <div><label>Status</label><select id="s-st"><option value="">Alle</option></select></div>
  <div><label>Zahlstatus</label><select id="s-ps"><option value="">Alle</option><option value="unpaid">Offen</option><option value="partlyPaid">Teilweise bezahlt</option><option value="fullyPaid">Bezahlt</option><option value="overpaid">Überzahlt</option></select></div>
  <div><label>Betrag € von – bis</label><input id="s-a1" class="amt" inputmode="decimal" placeholder="z. B. 575,52" title="Nur „von“ ausgefüllt = genau dieser Betrag (brutto oder netto, ±1 Cent)"> – <input id="s-a2" class="amt" inputmode="decimal" placeholder="leer = genau"></div>
  <button class="go" id="s-go">🔍 Suchen</button><button class="sec" id="s-clr">Leeren</button><button id="s-batch" style="display:none;background:#5b3fa8;margin-left:auto">🖨 Alle Rechnungen als eine PDF</button>
 </div>
 <div class="wrap"><div class="info" id="s-info"></div><div id="s-res"></div></div>
</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);

  /* ---------- Stammdaten ---------- */
  let REF = {}, PAY = {}, ST = {}, ZUG = 0;
  const CH = [['woo', 'WooCommerce', /woo/i], ['amazon', 'Amazon', /amazon/i], ['ebay', 'eBay', /ebay/i], ['otto', 'Otto', /otto/i], ['kaufland', 'Kaufland', /kaufland|hitmeister/i], ['manual', 'Manuell', /manuell/i], ['shop', 'Shop (noosy)', /mandant|shop/i]];
  const chOf = rid => { const n = REF[rid] || ''; const c = CH.find(x => x[2].test(n)); return c ? c[0] : 'other'; };
  const PAYNAME = { 6034: 'WooCommerce Payments', 6001: 'PayPal', 2: 'Rechnung', 7: 'Vorkasse', 9: 'Amazon', 23: 'Otto', 15: 'Kaufland' };
  const payName = id => PAYNAME[id] || PAY[id] || (id ? 'Zahlungsart ' + id : '–');
  try {
    const [r, p, s, cl] = await Promise.all([api('/rest/orders/referrers'), api('/rest/payments/methods'), api('/rest/orders/statuses?itemsPerPage=250'), api('/rest/accounts/contacts/classes')]);
    arr(r).forEach(x => REF[Number(x.id)] = x.name);
    arr(p).forEach(x => PAY[x.id] = x.paymentKey === 'PREPAYMENT' ? 'Vorkasse' : x.name);
    arr(s).forEach(x => ST[x.statusId] = (x.names && (x.names.de || x.names.en)) || x.statusId);
    ZUG = Number(Object.keys(cl || {}).find(id => /zugferd|e-?rechnung/i.test(cl[id]))) || 0;
  } catch (e) { $('#s-info').innerHTML = '<span class="err">Stammdaten: ' + esc(e.message) + '</span>'; }
  $('#s-ch').innerHTML += CH.map(c => `<option value="${c[0]}">${c[1]}</option>`).join('') + '<option value="other">Sonstige</option>';
  // häufige Zahlungsarten zuerst, danach alle übrigen
  const top = [6034, 6001, 2, 7, 9, 23, 15];
  $('#s-pay').innerHTML += top.map(id => `<option value="${id}">${esc(payName(id))}</option>`).join('') + '<option disabled>──────────</option>' +
    Object.keys(PAY).filter(id => !top.includes(Number(id))).sort((a, b) => String(PAY[a]).localeCompare(String(PAY[b]))).map(id => `<option value="${id}">${esc(PAY[id])}</option>`).join('');
  $('#s-st').innerHTML += Object.keys(ST).sort((a, b) => a - b).map(id => `<option value="${id}">${esc(String(ST[id]).replace(/^\s*[\d.]+\s*\|\s*/, ''))} (${id})</option>`).join('');

  const timeLabel = () => $('#s-time').value === 'c' ? `${deDate($('#s-from').value)}–${deDate($('#s-to').value)}` : $('#s-time').selectedOptions[0].textContent;
  $('#s-time').addEventListener('change', () => { const c = $('#s-time').value === 'c'; $('#s-cust').style.display = $('#s-cust2').style.display = c ? '' : 'none'; if (c && !$('#s-from').value) { const n = new Date(), a = new Date(n.getFullYear(), n.getMonth() - 1, 1), b = new Date(n.getFullYear(), n.getMonth(), 0); $('#s-from').value = isoDay(a); $('#s-to').value = isoDay(b); } });

  /* ---------- Suche ---------- */
  const W = 'with[]=addresses&with[]=amounts&with[]=shippingPackages&with[]=orderReferences';
  // Zeitraum-Liste parallel laden und 5 Minuten merken → Filter wechseln geht dann sofort
  const CACHE = {};
  async function ordersPaged(q, max, info) {
    const key = q + '|' + max;
    if (CACHE[key] && Date.now() - CACHE[key].t < 300000) return CACHE[key].list;
    const get = p => api(`/rest/orders?${q}&${W}&itemsPerPage=250&page=${p}`);
    const first = await get(1);
    const last = Math.min(first.lastPageNumber || 1, Math.ceil(max / 250));
    const pages = []; for (let p = 2; p <= last; p++) pages.push(p);
    const res = [first]; let done = 1;
    for (let i = 0; i < pages.length; i += 6) {
      res.push(...await Promise.all(pages.slice(i, i + 6).map(p => get(p).then(j => { done++; info(`Lade Aufträge … ${Math.min(done * 250, first.totalsCount)} / ${first.totalsCount}`); return j; }))));
    }
    const list = res.flatMap(j => j.entries || []).slice(0, max);
    CACHE[key] = { t: Date.now(), list };
    return list;
  }
  async function byId(id) { try { return [await api(`/rest/orders/${id}?${W}`)]; } catch (e) { return []; } }
  async function search() {
    const q = $('#s-q').value.trim(), tv = $('#s-time').value, cust = tv === 'c', mon = /^m\d$/.test(tv) || cust, days = mon ? 0 : Number(tv);
    let from = null, to = null;
    if (cust) {
      const a = $('#s-from').value, b = $('#s-to').value;
      if (!a || !b) { $('#s-info').innerHTML = '<span class="err">Bitte „von“ und „bis“ eintragen.</span>'; return; }
      if (a > b) { $('#s-info').innerHTML = '<span class="err">„von“ liegt nach „bis“.</span>'; return; }
      const e = new Date(b + 'T12:00:00'); e.setDate(e.getDate() + 1);
      from = a + 'T00:00:00+01:00'; to = isoDay(e) + 'T00:00:00+01:00';
    } else if (mon) { const n = new Date(), a = new Date(n.getFullYear(), n.getMonth() - Number(tv[1]), 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 1); from = isoDay(a) + 'T00:00:00+01:00'; to = isoDay(b) + 'T00:00:00+01:00'; }
    else if (days >= 0) { const d = new Date(); d.setDate(d.getDate() - days); from = isoDay(d) + 'T00:00:00+01:00'; }
    $('#s-go').disabled = true; $('#s-info').textContent = 'Suche …'; $('#s-res').innerHTML = '';
    const t0 = performance.now();
    try {
      let list = [], textHit = false;
      if (q) {
        textHit = true;
        const jobs = [];
        const enc = encodeURIComponent(q);
        jobs.push(api(`/rest/orders?externalOrderId=${enc}&${W}`).then(j => j.entries || []).catch(() => []));
        if (/^\d+$/.test(q)) {
          jobs.push(byId(q));
          // Rechnungsnummer → Auftrag
          jobs.push(api(`/rest/orders/documents/find?numberWithPrefix=${enc}&with[]=references`).then(async j => { const ids = [...new Set((j.entries || []).flatMap(d => (d.references || []).filter(r => r.type === 'order').map(r => r.value)))]; return (await Promise.all(ids.map(byId))).flat(); }).catch(() => []));
          jobs.push(api(`/rest/orders?contactId=${q}&${W}&itemsPerPage=100`).then(j => j.entries || []).catch(() => []));
        }
        if (!/^\d+$/.test(q) || q.length >= 4) {
          // Name / Firma / E-Mail → Kunden → deren Aufträge
          jobs.push(api(`/rest/accounts/contacts?itemsPerPage=15&fullText=${enc}`).then(async j => { const cs = (j.entries || []).slice(0, 15); return (await Promise.all(cs.map(c => api(`/rest/orders?contactId=${c.id}&${W}&itemsPerPage=100`).then(x => x.entries || []).catch(() => [])))).flat(); }).catch(() => []));
        }
        const seen = new Set();
        (await Promise.all(jobs)).flat().forEach(o => { if (o && o.id && !seen.has(o.id)) { seen.add(o.id); list.push(o); } });
        if (from) list = list.filter(o => (o.createdAt || '') >= from.slice(0, 10));
        if (to) list = list.filter(o => (o.createdAt || '') < to.slice(0, 10));
      } else {
        list = await ordersPaged((from ? 'createdAtFrom=' + encodeURIComponent(from) : '') + (to ? '&createdAtTo=' + encodeURIComponent(to) : ''), !mon && (days < 0 || days > 90) ? 3000 : 5000, t => $('#s-info').textContent = t);
        if (to) list = list.filter(o => (o.createdAt || '') < to.slice(0, 10));
      }
      const ch = $('#s-ch').value, pay = $('#s-pay').value, st = $('#s-st').value, ps = $('#s-ps').value;
      const num = v => { v = String(v || '').trim().replace(/[€\s]/g, ''); if (!v) return null; v = v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v; const n = Number(v); return isFinite(n) ? n : null; };
      const a1 = num($('#s-a1').value), a2 = num($('#s-a2').value);
      const amOk = o => {
        if (a1 == null && a2 == null) return true;
        const am = (o.amounts || []).find(x => x.isSystemCurrency) || (o.amounts || [])[0] || {};
        const g = Number(am.invoiceTotal ?? am.grossTotal) || 0, n = Number(am.netTotal) || 0;
        if (a1 != null && a2 == null) return Math.abs(g - a1) < 0.011 || Math.abs(n - a1) < 0.011 || Math.abs((Number(am.paidAmount) || 0) - a1) < 0.011;
        return g >= (a1 ?? -Infinity) - 0.001 && g <= (a2 ?? Infinity) + 0.001;
      };
      list = list.filter(o => (!ch || chOf(Number(o.referrerId)) === ch) && (!pay || String(prop(o, 3)) === pay) && (!st || String(o.statusId) === st) && (!ps || String(prop(o, 4)) === ps) && amOk(o));
      list.sort((a, b) => b.id - a.id);
      await markAccepted(list);
      ROWS = list;
      render(list, Math.round(performance.now() - t0), textHit);
    } catch (e) { $('#s-info').innerHTML = '<span class="err">✖ ' + esc(e.message) + '</span>'; }
    $('#s-go').disabled = false;
  }
  const prop = (o, t) => ((o.properties || []).find(p => p.typeId == t) || {}).value;
  let ROWS = [];
  // Angebote, aus denen schon ein Auftrag gemacht wurde (Auftrag hat das Angebot als „parent“) → als angenommen kennzeichnen
  const ACC = {}, FROM = {};
  const parentOf = o => ((o.orderReferences || []).find(r => r.referenceType === 'parent') || {}).referenceOrderId;
  const contactOf = o => ((o.relations || []).find(r => r.referenceType === 'contact' && r.relation === 'receiver') || {}).referenceId;
  async function markAccepted(list) {
    list.forEach(o => { const p = parentOf(o); if (p && o.typeId !== 7) { ACC[p] = ACC[p] || o.id; FROM[o.id] = p; } });
    const open = list.filter(o => o.typeId === 7 && !ACC[o.id]);
    const cs = [...new Set(open.map(contactOf).filter(Boolean))].slice(0, 20);
    await Promise.all(cs.map(c => api(`/rest/orders?contactId=${c}&orderType=1&with[]=orderReferences&itemsPerPage=100`).then(j => (j.entries || []).forEach(o => { const p = parentOf(o); if (p) { ACC[p] = ACC[p] || o.id; FROM[o.id] = p; } })).catch(() => {})));
  }
  function render(list, ms, textHit) {
    const days = timeLabel();
    $('#s-info').textContent = `${list.length} Auftr${list.length === 1 ? 'ag' : 'äge'} gefunden · Zeitraum: ${days} · ${(ms / 1000).toFixed(1)} s` + (!textHit && !/^m/.test($('#s-time').value) && (Number($('#s-time').value) < 0 || Number($('#s-time').value) > 90) ? ' · bei langem Zeitraum nur die neuesten 3000 Aufträge durchsucht – für ältere bitte Name/Nummer eingeben' : '');
    const inv = list.filter(canInv);
    $('#s-batch').style.display = inv.length ? '' : 'none'; $('#s-batch').textContent = `🖨 ${inv.length} Rechnung${inv.length === 1 ? '' : 'en'} als eine PDF`;
    if (!list.length) { $('#s-res').innerHTML = '<div class="empty">Nichts gefunden. Zeitraum auf „Alle“ stellen oder anders suchen.</div>'; return; }
    const shown = list.slice(0, 500);
    $('#s-res').innerHTML = `<table><thead><tr><th>Auftrag</th><th>Datum</th><th>Kanal</th><th>Kunde</th><th>Bestell-Nr.</th><th>Sendung</th><th>Zahlungsart</th><th>Status</th><th>Zahlstatus</th><th class="r">Betrag</th><th>Dokumente</th></tr></thead><tbody>${shown.map(row).join('')}</tbody></table>${list.length > 500 ? '<div class="info">… nur die ersten 500 angezeigt – bitte eingrenzen.</div>' : ''}`;
    $('#s-res').querySelectorAll('button.doc[data-doc]').forEach(b => b.onclick = () => openDoc(Number(b.closest('tr').dataset.id), b.dataset.doc, b));
    $('#s-res').querySelectorAll('button.doc.mail').forEach(b => b.onclick = () => mailDlg(Number(b.closest('tr').dataset.id)));
    $('#s-res').querySelectorAll('button.exp').forEach(b => b.onclick = () => toggleItems(b));
  }
  // Sendungsnummer(n) → DHL-Sendungsverfolgung im neuen Fenster
  const trackUrl = n => 'https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=' + encodeURIComponent(n);
  const trackHtml = o => [...new Set((o.shippingPackages || []).map(p => String(p.packageNumber || '').trim()).filter(Boolean))].map(n => `<a class="trk" href="${trackUrl(n)}" target="_blank" rel="noopener" title="Bei DHL verfolgen">📦 ${esc(n)}</a>`).join('<br>') || '<span class="sm">–</span>';
  // Aufklappen: gekaufte Artikel mit Menge und Preis
  const VNR = {};
  async function toggleItems(b) {
    const tr = b.closest('tr'), nx = tr.nextElementSibling;
    if (nx && nx.classList.contains('itrow')) { nx.remove(); b.textContent = '▸'; return; }
    b.textContent = '▾';
    const o = ROWS.find(x => x.id == tr.dataset.id); if (!o) return;
    const d = document.createElement('tr'); d.className = 'itrow';
    d.innerHTML = `<td colspan="${tr.children.length}"><div class="items">lade …</div></td>`; tr.after(d);
    const its = (o.orderItems || []).filter(i => i.typeId !== 9);
    const need = [...new Set(its.map(i => i.itemVariationId).filter(v => v > 0 && !(v in VNR)))];
    if (need.length) { try { const j = await api('/rest/items/variations?itemsPerPage=100&id=' + need.join(',')); (j.entries || []).forEach(v => VNR[v.id] = v.number); } catch (e) {} need.forEach(v => { if (!(v in VNR)) VNR[v] = ''; }); }
    const am = (o.amounts || []).find(x => x.isSystemCurrency) || (o.amounts || [])[0] || {};
    const cur = am.currency;
    const lbl = { 1: '', 2: 'Bundle', 3: 'Bundle-Teil', 4: 'Gutschein', 5: 'Gutschein', 6: 'Versand', 7: 'Zahlungsaufschlag', 8: 'Geschenkverpackung', 11: 'Pfand', 12: 'Bestellartikel' };
    const rows = its.map(i => {
      const a = (i.amounts || []).find(x => x.isSystemCurrency) || (i.amounts || [])[0] || {};
      const q = Number(i.quantity) || 0, disc = a.isPercentage && Number(a.discount) ? Number(a.discount) : 0;
      const g = Number(a.priceGross ?? a.priceOriginalGross ?? 0), n = Number(a.priceNet ?? a.priceOriginalNet ?? 0);
      const name = dec(String(i.orderItemName || '')).replace(/^\[[^\]]+\]\s*/, '');
      return `<tr${i.typeId === 6 ? ' class="ship"' : ''}><td class="nw">${esc(VNR[i.itemVariationId] || (lbl[i.typeId] ?? ''))}</td><td>${esc(name)}</td><td class="r">${q}</td><td class="r">${eur(n, cur)}</td><td class="r">${eur(g, cur)}</td><td class="r">${disc ? disc + ' %' : ''}</td><td class="r"><b>${eur(q * g * (1 - disc / 100), cur)}</b></td></tr>`;
    }).join('');
    d.querySelector('.items').innerHTML = `<table class="it"><thead><tr><th>Art.-Nr.</th><th>Artikel</th><th class="r">Menge</th><th class="r">Einzel netto</th><th class="r">Einzel brutto</th><th class="r">Rabatt</th><th class="r">Summe brutto</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="6" class="r">Gesamt netto / brutto</td><td class="r"><b>${eur(am.netTotal, cur)} / ${eur(am.invoiceTotal ?? am.grossTotal, cur)}</b></td></tr></tfoot></table>`;
  }
  const PS = { unpaid: 'Offen', partlyPaid: 'Teilweise', fullyPaid: 'Bezahlt', overpaid: 'Überzahlt' };
  const psHtml = (o, am) => {
    if (o.typeId === 7) return '<span class="sm">–</span>';
    const v = String(prop(o, 4) || ''); if (!v) return '<span class="sm">–</span>';
    const paid = Number(am.paidAmount) || 0, tot = Number(am.invoiceTotal ?? am.grossTotal) || 0;
    const t = v === 'partlyPaid' || v === 'overpaid' ? ` title="bezahlt ${eur(paid, am.currency)} von ${eur(tot, am.currency)}"` : '';
    return `<span class="ps ${esc(v)}"${t}>${esc(PS[v] || v)}</span>${v === 'partlyPaid' ? `<div class="sm">${eur(paid, am.currency)}</div>` : ''}`;
  };
  function row(o) {
    const bid = ((o.addressRelations || []).find(r => r.typeId == 1) || {}).addressId;
    const rel = (o.addresses || []).find(x => x.id == bid) || (o.addresses || [])[0] || {};
    const comp = dec(rel.name1 || ''), pers = dec([rel.name2, rel.name3].filter(Boolean).join(' '));
    const mail = ((rel.options || []).find(x => x.typeId == 5) || {}).value || '';
    const am = (o.amounts || []).find(x => x.isSystemCurrency) || (o.amounts || [])[0] || {};
    const ref = REF[Number(o.referrerId)] || ('Herkunft ' + o.referrerId);
    const mp = /amazon|otto/i.test(ref);
    const acc = o.typeId === 7 && ACC[o.id];
    const held = Number(o.statusId) === 3.2 ? '<span class="chip hold" title="Zurückgestellt – Versand erst später (siehe Notiz)">⏸ zurückgestellt</span> ' : '';
    const typ = held + (acc ? `<span class="chip ok" title="Aus diesem Angebot wurde Auftrag ${ACC[o.id]} erstellt">Angebot ✔ angenommen</span> ` : o.typeId === 7 ? '<span class="chip">Angebot</span> ' : o.typeId === 4 ? '<span class="chip">Gutschrift</span> ' : o.typeId === 3 ? '<span class="chip">Retoure</span> ' : o.typeId === 5 ? '<span class="chip gw">🛠 Gewährleistung</span> ' : o.typeId === 6 ? '<span class="chip">Reparatur</span> ' : o.typeId === 2 ? '<span class="chip">Lieferauftrag</span> ' : o.typeId === 8 ? '<span class="chip">Vorbestellung</span> ' : '');
    const link = id => `<a href="/plenty/terra/order/order-ui/${id}" target="_blank" rel="noopener">${id}</a>`;
    const sub = acc ? `<div class="sm">→ Auftrag ${link(ACC[o.id])}</div>` : FROM[o.id] ? `<div class="sm">${o.typeId === 1 ? 'aus Angebot' : 'zu Auftrag'} ${link(FROM[o.id])}</div>` : '';
    return `<tr data-id="${o.id}"${acc ? ' class="acc"' : ''}>
      <td class="nw"><button class="exp" title="Artikel anzeigen">▸</button>${typ}<a class="oid" href="/plenty/terra/order/order-ui/${o.id}" target="_blank" rel="noopener">${o.id}</a>${sub}</td>
      <td class="nw">${deDate(o.createdAt)}<div class="sm">${(o.createdAt || '').slice(11, 16)}</div></td>
      <td class="nw">${esc(ref)}</td>
      <td><b>${esc(comp || pers || '–')}</b>${comp && pers ? '<div class="sm">' + esc(pers) + '</div>' : ''}<div class="sm">${esc([rel.postalCode, dec(rel.town || '')].filter(Boolean).join(' '))}${mail ? ' · ' + esc(mail) : ''}</div></td>
      <td class="nw">${esc(prop(o, 7) || '')}</td>
      <td class="nw">${trackHtml(o)}</td>
      <td class="nw">${esc(payName(Number(prop(o, 3))))}</td>
      <td>${esc(String(o.statusName || ST[o.statusId] || o.statusId))}</td>
      <td>${psHtml(o, am)}</td>
      <td class="r">${eur(am.invoiceTotal ?? am.grossTotal, am.currency)}</td>
      <td class="nw">${o.typeId === 7 ? '<span class="nodoc">–</span>' : mp ? '<span class="nodoc" title="Rechnung erstellt der Marktplatz">– </span>' : '<button class="doc" data-doc="invoice" title="Rechnung öffnen / drucken">R</button>'}${o.typeId === 7 ? '' : '<button class="doc" data-doc="delivery_note" title="Lieferschein öffnen / drucken">L</button>'}<button class="doc mail" title="E-Mail mit Vorlage senden (z. B. Retourenlink)">✉</button></td>
    </tr>`;
  }

  // Rechnung möglich: echte Aufträge, nicht Amazon/Otto (die rechnen selbst ab)
  const canInv = o => o.typeId === 1 && !/amazon|otto/i.test(REF[Number(o.referrerId)] || '');

  /* ---------- Sammel-PDF: alle vorhandenen Rechnungen der Trefferliste in einer PDF (z. B. für den Steuerberater) ---------- */
  let PDFLIB = null;
  const loadPdfLib = () => PDFLIB || (PDFLIB = new Promise((res, rej) => { if (window.PDFLib) return res(window.PDFLib); const sc = document.createElement('script'); sc.src = 'pdf-lib.min.js?v=1'; sc.onload = () => res(window.PDFLib); sc.onerror = () => { PDFLIB = null; rej(new Error('PDF-Bibliothek konnte nicht geladen werden')); }; document.head.appendChild(sc); }));
  async function batchPdf() {
    const list = ROWS.filter(canInv);
    if (!list.length) return;
    const lbl = [timeLabel(), $('#s-ch').value ? $('#s-ch').selectedOptions[0].textContent : '', $('#s-pay').value ? $('#s-pay').selectedOptions[0].textContent : ''].filter(Boolean).join(' · ');
    if (!confirm(`${list.length} Aufträge (${lbl}).\nAlle vorhandenen Rechnungen zu einer PDF zusammenfügen?\n\nEs werden keine neuen Rechnungen erstellt – Aufträge ohne Rechnung werden am Ende aufgelistet.`)) return;
    const m = modal('Sammel-PDF Rechnungen · ' + lbl);
    const st = t => m.querySelector('.pst').textContent = t;
    try {
      st('lade PDF-Werkzeug …');
      const { PDFDocument } = await loadPdfLib();
      const found = [], missing = [], failed = [];
      let done = 0;
      const one = async o => {
        try {
          const docs = (await findDocs(o.id, 'invoice')).filter(d => d.status === 'done' && !isXml(d));
          const d = docs[0];
          if (!d) { missing.push(o.id); return; }
          const r = await fetch('/rest/documents/' + d.id, { headers: { Authorization: 'Bearer ' + TOKEN } });
          if (!r.ok) throw new Error('Download ' + r.status);
          found.push({ o, d, buf: await r.arrayBuffer() });
        } catch (e) { failed.push(o.id + ' (' + e.message + ')'); }
        finally { done++; st(`lade Rechnungen … ${done} / ${list.length}`); }
      };
      for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(one));
      if (!found.length) throw new Error('Keine Rechnungen gefunden.');
      // nach Rechnungsnummer sortiert, so wie im Ordner abgeheftet
      found.sort((a, b) => String(a.d.numberWithPrefix).localeCompare(String(b.d.numberWithPrefix), 'de', { numeric: true }));
      st('füge zusammen …');
      const out = await PDFDocument.create();
      for (const f of found) {
        try { const src = await PDFDocument.load(f.buf, { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p)); }
        catch (e) { failed.push(f.o.id + ' (PDF defekt)'); }
      }
      const bytes = await out.save();
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const fr = m.querySelector('iframe'); fr.src = url;
      const nums = found.map(f => f.d.numberWithPrefix).filter(Boolean);
      m.querySelector('.pst').innerHTML = `<b>${found.length} Rechnungen</b> · ${out.getPageCount()} Seiten${nums.length ? ' · Nr. ' + esc(nums[0]) + ' bis ' + esc(nums[nums.length - 1]) : ''}` +
        (missing.length ? ` · <span class="err">${missing.length} ohne Rechnung: ${esc(missing.slice(0, 15).join(', '))}${missing.length > 15 ? ' …' : ''}</span>` : '') +
        (failed.length ? ` · <span class="err">Fehler: ${esc(failed.slice(0, 5).join(', '))}</span>` : '');
      const pb = m.querySelector('[data-p]'); pb.disabled = false;
      pb.onclick = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { window.open(url, '_blank'); } };
      const dl = m.querySelector('[data-dl]'); dl.href = url; dl.download = ('Rechnungen ' + lbl).replace(/[^\wäöüÄÖÜß .-]+/g, '_').replace(/\s+/g, '_') + '.pdf'; dl.style.display = '';
    } catch (e) { const s = m.querySelector('.pst'); s.textContent = '✖ ' + e.message; s.style.color = '#c00000'; }
  }

  /* ---------- Dokumente (vorhandene öffnen, fehlende nur nach Rückfrage erstellen) ---------- */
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
  async function findDocs(id, type) { const j = await api('/rest/orders/documents/find?orderId=' + id + '&type=' + type); return (j.entries || []).filter(d => d.type === type).sort((a, b) => b.id - a.id); }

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
  /* ---------- E-Mail mit Vorlage aus dem Mail-Template-Builder ----------
     Vorlagen: /rest/mail_templates/folders/list · Vorschau mit Platzhaltern des Auftrags: loadPreview/-<templateId>
     Text, Betreff und Empfänger können vor dem Senden geändert werden. Gesendet wird erst nach Klick + Bestätigung. */
  let TPLS = null;
  async function loadTpls() {
    if (TPLS) return TPLS;
    const f = await api('/rest/mail_templates/folders/list'); const out = [];
    const walk = (n, path) => (n || []).forEach(x => { if (x.type === 'folder') walk(x.children, path ? path + ' / ' + x.details.name : x.details.name); else if (x.details && x.details.templateId) out.push({ id: x.details.templateId, name: x.details.name, folder: path || '' }); });
    walk(f, '');
    // eigene Vorlagen zuerst, Plenty-Standardvorlagen ans Ende
    out.sort((a, b) => (/standard|neue vorlagen/i.test(a.folder) - /standard|neue vorlagen/i.test(b.folder)) || a.name.localeCompare(b.name, 'de'));
    return TPLS = out;
  }
  async function mailDlg(orderId) {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="mbox"><div style="display:flex;align-items:center;gap:10px"><h3 style="margin:0">✉ E-Mail zu Auftrag ${orderId}</h3><button class="sec" data-x style="margin-left:auto">✕ Schließen</button></div>
      <div><label>Vorlage</label><select data-tpl><option value="">Vorlagen werden geladen …</option></select></div>
      <div data-form style="display:none;flex-direction:column;gap:8px">
        <div style="display:flex;gap:10px"><div style="flex:2"><label>An (mehrere mit Komma)</label><input data-to></div><div style="flex:1"><label>CC</label><input data-cc></div></div>
        <div><label>Betreff</label><input data-subj></div>
        <div><label>Text – direkt hier im Feld ändern</label><div class="mbody" contenteditable="true" data-body></div></div>
        <div class="att" data-att></div>
        <div style="display:flex;gap:10px;align-items:center"><button data-send style="background:#2e9a6b;font-size:14px;padding:8px 18px">✉ Jetzt senden</button><span class="mmsg" data-msg></span></div>
      </div></div>`;
    $('#ks').appendChild(m);
    const q = s => m.querySelector(s), msg = (t, err) => { q('[data-msg]').textContent = t; q('[data-msg]').style.color = err ? '#c00000' : '#1f7a45'; };
    q('[data-x]').onclick = () => m.remove();
    let PV = null, TID = null;
    try {
      const T = await loadTpls(); const G = [...new Set(T.map(t => t.folder))];
      q('[data-tpl]').innerHTML = '<option value="">– Vorlage wählen –</option>' + G.map(g => `<optgroup label="${esc(g || 'Eigene Vorlagen')}">` + T.filter(t => t.folder === g).map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('') + '</optgroup>').join('');
      const pre = T.find(t => /retoure/i.test(t.name)); if (pre) q('[data-tpl]').value = pre.id;
    } catch (e) { q('[data-tpl]').innerHTML = '<option>✖ ' + esc(e.message) + '</option>'; return; }
    const load = async () => {
      TID = Number(q('[data-tpl]').value); if (!TID) { q('[data-form]').style.display = 'none'; return; }
      q('[data-form]').style.display = 'flex'; msg('Lade Vorschau …');
      try {
        PV = await api(`/rest/mail_templates/email_service/loadPreview/-${TID}?accountType=webstore&loadAttachments=true&contacts=&orders=${orderId}&emails=&lang=de&receiver=0`);
        q('[data-to]').value = (PV.to || []).map(x => x.email || x.address).filter(Boolean).join(', ');
        q('[data-cc]').value = (PV.cc || []).map(x => x.email || x.address).filter(Boolean).join(', ');
        q('[data-subj]').value = PV.subject || '';
        q('[data-body]').innerHTML = PV.body || '';
        q('[data-att]').textContent = (PV.attachments || []).length ? '📎 Anhänge: ' + PV.attachments.map(a => a.name).join(', ') : 'keine Anhänge';
        msg((PV.to || []).length ? '' : '⚠ Keine E-Mail-Adresse beim Kunden – bitte oben eintragen', !(PV.to || []).length);
      } catch (e) { msg('✖ ' + e.message, true); }
    };
    q('[data-tpl]').onchange = load; if (q('[data-tpl]').value) load();
    q('[data-send]').onclick = async () => {
      if (!PV) return;
      const parse = v => v.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
      const to = parse(q('[data-to]').value), cc = parse(q('[data-cc]').value);
      if (!to.length || [...to, ...cc].some(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) return msg('✖ Ungültige oder fehlende E-Mail-Adresse', true);
      const tname = (TPLS.find(t => t.id === TID) || {}).name || TID;
      if (!confirm(`E-Mail „${tname}“ zu Auftrag ${orderId} jetzt senden an:\n${to.join(', ')}${cc.length ? '\nCC: ' + cc.join(', ') : ''}`)) return;
      q('[data-send]').disabled = true; msg('Sende …');
      try {
        const accs = await api('/rest/mail_templates/email_service/accounts?accountType=webstore');
        const al = Array.isArray(accs) ? accs : (accs.entries || Object.values(accs || {}));
        const account = al.find(x => x.id === PV.clientId) || al[0]; if (!account) throw new Error('Kein E-Mail-Konto gefunden');
        const mk = (list, old) => list.map(e => { const o = (old || []).find(x => (x.email || x.address || '').toLowerCase() === e.toLowerCase()); return { email: e, address: e, name: o ? o.name || '' : '' }; });
        const r = await api('/rest/mail_templates/email_service/sendPreview', { method: 'POST', body: JSON.stringify({ account, to: mk(to, PV.to), cc: mk(cc, PV.cc), bcc: PV.bcc || [], replyTo: PV.replyTo || [], subject: q('[data-subj]').value, body: q('[data-body]').innerHTML, attachments: PV.attachments || [], orders: [orderId], templateId: -TID }) });
        if (!(r && (r.success === 1 || r.success === true))) throw new Error((r && r.message) || 'E-Mail konnte nicht gesendet werden');
        msg('✔ Gesendet an ' + to.join(', '));
      } catch (e) { msg('✖ ' + e.message, true); q('[data-send]').disabled = false; }
    };
  }
  function modal(title) {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box"><div class="ph"><h3>${esc(title)}</h3><span class="pst">wird geladen …</span><span style="margin-left:auto;display:flex;gap:8px" class="btns"><button data-p disabled>🖨 Drucken</button><a data-dl class="btnl" style="display:none">⬇ PDF</a><button class="sec" data-x>✕ Schließen</button></span></div><iframe></iframe></div>`;
    $('#ks').appendChild(m);
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.onclick = e => { if (e.target === m) m.remove(); };
    return m;
  }
  async function openDoc(id, type, btn) {
    const label = type === 'invoice' ? 'Rechnung' : 'Lieferschein';
    btn.className = 'doc busy';
    let m = null;
    try {
      let docs = await findDocs(id, type), d = docs[0];
      if (!d) {
        btn.className = 'doc';
        if (!confirm(`Für Auftrag ${id} gibt es noch keine ${label}.\nJetzt in Plenty erstellen?`)) return;
        btn.className = 'doc busy';
        m = modal(`${label} · Auftrag ${id}`); m.querySelector('.pst').textContent = 'wird in Plenty erstellt …';
        let body = {};
        try { const j = await api('/rest/comments/order/' + id); const dt = arr(j).filter(c => /^Dokumenttext: /.test(c.text || '')).sort((a, b) => b.id - a.id)[0]; if (dt) { const t = dt.text.replace(/^Dokumenttext: /, '').trim(); if (t && t !== '(leer)') body = { comment: t }; } } catch (e) {}
        await api('/rest/orders/' + id + '/documents/' + type + '/generate', { method: 'POST', body: JSON.stringify(body) });
        for (let i = 0; i < 30 && !(d && d.status === 'done'); i++) { await new Promise(r => setTimeout(r, 1000)); d = (await findDocs(id, type))[0]; m.querySelector('.pst').textContent = 'wird erstellt … ' + (i + 1) + ' s'; }
      }
      if (!m) m = modal(`${label} · Auftrag ${id}`);
      for (let i = 0; i < 30 && d && d.status !== 'done'; i++) { await new Promise(r => setTimeout(r, 1000)); d = (await findDocs(id, type))[0]; }
      if (!d || d.status !== 'done') throw new Error(label + ' wurde nicht fertig erstellt');
      // E-Rechnung: gleiche Nummer kann als PDF und XML vorliegen → PDF anzeigen, XML zusätzlich
      let sib = [d];
      if (d.numberWithPrefix) for (let i = 0; i < 6; i++) {
        sib = (await findDocs(id, type)).filter(x => x.numberWithPrefix === d.numberWithPrefix && x.status === 'done');
        if (sib.some(x => !isXml(x)) || !sib.some(isXml)) break;
        await new Promise(r => setTimeout(r, 1000));
      }
      if (!sib.length) sib = [d];
      const pdfD = sib.find(x => !isXml(x)), xmlD = sib.find(isXml), view = pdfD || d, vx = isXml(view);
      const r = await fetch('/rest/documents/' + view.id, { headers: { Authorization: 'Bearer ' + TOKEN } });
      if (!r.ok) throw new Error('Download ' + r.status);
      const buf = await r.arrayBuffer();
      const url = URL.createObjectURL(new Blob([buf], { type: vx ? 'text/xml' : 'application/pdf' }));
      const fr = m.querySelector('iframe'); fr.src = url;
      const emb = !vx && !xmlD && type === 'invoice' ? await pdfXml(buf) : null;
      m.querySelector('.pst').innerHTML = esc(d.numberWithPrefix ? 'Nr. ' + d.numberWithPrefix + ' · ' + deDate(d.createdAt) : '') + (emb ? ' <span class="chip e">E-Rechnung ZUGFeRD (XML in der PDF)</span>' : xmlD ? ` <span class="chip e">E-Rechnung ${pdfD ? 'PDF + XML' : 'nur XML'}</span>` : '') + (docs.length > sib.length ? ` <span class="sm">(${docs.length - sib.length} ältere Version(en) vorhanden)</span>` : '');
      const pb = m.querySelector('[data-p]'); pb.disabled = vx;
      pb.onclick = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { window.open(url, '_blank'); } };
      const base = `${label}_${d.numberWithPrefix || id}`;
      const dl = m.querySelector('[data-dl]'); dl.href = url; dl.download = base + (vx ? '.xml' : '.pdf'); dl.textContent = vx ? '⬇ XML' : '⬇ PDF'; dl.style.display = '';
      let xblob = emb ? new Blob([emb], { type: 'application/xml' }) : null;
      if (xmlD && pdfD) { const xr = await fetch('/rest/documents/' + xmlD.id, { headers: { Authorization: 'Bearer ' + TOKEN } }); if (xr.ok) xblob = new Blob([await xr.arrayBuffer()], { type: 'application/xml' }); }
      if (xblob) { const a = document.createElement('a'); a.className = 'btnl'; a.style.background = '#5b3fa8'; a.href = URL.createObjectURL(xblob); a.download = base + '.xml'; a.textContent = '⬇ XML (E-Rechnung)'; dl.after(a); }
      if (type === 'invoice') addSendBtn(pb.parentNode, id, (t, bad) => { const e = m.querySelector('.pst'); e.textContent = t; e.style.color = bad ? '#c00000' : '#1f7a4d'; });
      btn.className = 'doc has';
    } catch (e) {
      btn.className = 'doc err';
      if (m) { const s = m.querySelector('.pst'); s.textContent = '✖ ' + e.message; s.style.color = '#c00000'; } else alert(label + ': ' + e.message);
    }
  }

  $('#s-go').onclick = search;
  $('#s-batch').onclick = batchPdf;
  $('#s-q').onkeydown = e => { if (e.key === 'Enter') search(); };
  ['#s-time', '#s-ch', '#s-pay', '#s-st', '#s-ps'].forEach(s => $(s).onchange = () => { if ($('#s-res').innerHTML) search(); });
  ['#s-a1', '#s-a2'].forEach(s => $(s).onkeydown = e => { if (e.key === 'Enter') search(); });
  ['#s-from', '#s-to'].forEach(s => $(s).onchange = () => { if ($('#s-from').value && $('#s-to').value) search(); });
  $('#s-clr').onclick = () => { $('#s-q').value = ''; $('#s-time').value = '30'; $('#s-cust').style.display = $('#s-cust2').style.display = 'none'; $('#s-ch').value = ''; $('#s-pay').value = ''; $('#s-st').value = ''; $('#s-ps').value = ''; $('#s-a1').value = ''; $('#s-a2').value = ''; $('#s-res').innerHTML = ''; $('#s-info').textContent = ''; $('#s-batch').style.display = 'none'; $('#s-q').focus(); };
  $('#s-q').focus();
})();
