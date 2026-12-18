/* Keycoon – Reiter „Neuer Auftrag“ (v0.7.2, 14.12.2026 – E-Rechnung ZUGFeRD)
   Eine Maske statt vieler Plenty-Schritte:
   1. Kunde suchen ODER neu anlegen (Firma + Ansprechpartner + Rechnungs-/Lieferadresse)
   2. Artikel hinzufügen (Suche nach Nummer/Name, Menge, Preis, Rabatt)
   3. Angebot oder Auftrag erstellen
   4. Angebot / Auftragsbestätigung als PDF erzeugen, ansehen und per E-Mail senden (Plenty-Vorlagen). */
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
  const arr = x => Array.isArray(x) ? x : Array.isArray(x && x.entries) ? x.entries : Object.values(x || {});
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const eur = n => (Number(n) || 0).toFixed(2).replace('.', ',') + ' €';
  const CNAME = (() => { let dn = null; try { dn = new Intl.DisplayNames(['de'], { type: 'region' }); } catch (e) {} return cc => { try { return dn ? dn.of(cc) : cc; } catch (e) { return cc; } }; })();

  const PLENTY_ID = 67841, WAREHOUSE = 102, VAT_COUNTRY = 15;
  const PRICE_IDS = [64, 34, 22];               // Manuell Sales Preis → VK PlentyShop → Woocommerce
  const TPL = { offer: -59, order_confirmation: -61 }; // E-Mail-Vorlagen „Angebot PDF-Anhang“, „Auftragsbestätigung PDF-Anhang“

  /* ---------- UI ---------- */
  const root = document.createElement('div'); window.__QE = root;
  root.innerHTML = `
<style>
#kn{position:fixed;inset:0;z-index:2147483000;background:#f4f6f8;font:13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2a33;display:flex;flex-direction:column}
#kn nav.top{display:flex;gap:4px;padding:6px 12px 0;background:#102a36}
#kn nav.top a{color:#000;text-decoration:none;padding:7px 18px;border-radius:6px 6px 0 0;font-weight:700;background:#87ceeb}
#kn nav.top a:hover{background:#b8e3f5;color:#000}
#kn nav.top a.on{background:#fff;color:#000;box-shadow:inset 0 4px 0 #1e6fd9}
#kn .wrap{flex:1;overflow:auto;padding:14px 16px 40px}
#kn .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;max-width:1500px}
#kn .card{background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.12);padding:14px 16px}
#kn .card.full{grid-column:1/-1}
#kn h2{margin:0 0 10px;font-size:16px;display:flex;align-items:center;gap:10px}
#kn h2 .n{display:inline-flex;width:24px;height:24px;border-radius:50%;background:#173f52;color:#fff;align-items:center;justify-content:center;font-size:13px}
#kn label{display:block;font-size:11px;color:#4b6470;margin:6px 0 2px}
#kn input,#kn select,#kn textarea{width:100%;box-sizing:border-box;padding:7px 8px;border:1px solid #b9c4ca;border-radius:5px;font:inherit;font-size:13px;background:#fff}
#kn input:focus,#kn select:focus{outline:2px solid #2e7d9a33;border-color:#2e7d9a}
#kn input.bad{border-color:#c00000;background:#fff3f3}
#kn .row{display:flex;gap:10px}#kn .row>div{flex:1}#kn .row>div.s{flex:0 0 110px}#kn .row>div.xs{flex:0 0 90px}
#kn button{padding:7px 13px;border:0;border-radius:5px;background:#2e7d9a;color:#fff;cursor:pointer;font:inherit;font-weight:600}
#kn button.sec{background:#45606d}#kn button.ok{background:#2e9a6b}#kn button.warn{background:#d68a00}
#kn button:disabled{opacity:.45;cursor:default}
#kn .tabs{display:flex;gap:6px;margin-bottom:8px}
#kn .tabs button{background:#e6ecef;color:#24475a}#kn .tabs button.on{background:#173f52;color:#fff}
#kn .hits{border:1px solid #d5dde1;border-radius:5px;max-height:220px;overflow:auto;margin-top:4px}
#kn .hit{padding:6px 9px;border-bottom:1px solid #eef2f4;cursor:pointer}
#kn .hit:hover{background:#eef6fa}#kn .hit small{color:#6a7f89}
#kn #pdf-drop{border:2px dashed #5b8fa8;background:#eef6fa;color:#173f52;border-radius:8px;padding:12px 16px;margin-bottom:10px;cursor:pointer;font-size:14px}#kn #pdf-drop.over{background:#d6ecf5;border-color:#173f52}
#kn .pdfres{background:#fffbe6;border:1px solid #e6cf73;border-radius:6px;padding:8px 12px;margin-bottom:10px;font-size:13px;line-height:1.5}#kn .pdfres.err{background:#ffe9e9;border-color:#e3a0a0}
#kn tr.pdfuns td{background:#fff3e0}
#kn .offers{margin-top:8px;background:#f1ecfb;border:1px solid #c9b8ef;border-radius:6px;padding:6px 10px;font-size:13px}#kn .offers .off{display:flex;gap:10px;align-items:center;margin-top:4px}#kn .offers .off a{font-size:12px}#kn .offers button{padding:3px 10px;font-size:12px;background:#5b3fa8;margin-left:auto}
#kn .offban{background:#f1ecfb;border-left:4px solid #5b3fa8;padding:6px 10px;margin:6px 0 4px;font-size:13px;border-radius:4px}
#kn .lp{font-size:11.5px;color:#5b3fa8;margin-top:3px}#kn .lp b{color:#3d2a7a}#kn .lp button{padding:1px 7px;font-size:11px;margin-left:6px;background:#5b3fa8}#kn .lp .old{color:#888}
#kn .sel{background:#e8f5ee;border:1px solid #9fd3b6;border-radius:6px;padding:8px 10px;margin-top:8px}
#kn table{border-collapse:collapse;width:100%}
#kn th{background:#dfe6ea;text-align:left;padding:6px;font-weight:600;white-space:nowrap}
#kn td{padding:5px 6px;border-bottom:1px solid #e6ebee;vertical-align:middle}
#kn td input{padding:5px 6px}
#kn td.r,#kn th.r{text-align:right}
#kn .tot td{font-weight:700;border-top:2px solid #c9d4da}
#kn .muted{color:#6a7f89}
#kn .msg{margin-top:10px;font-weight:600;white-space:pre-wrap}
#kn .err{color:#c00000}#kn .good{color:#1f7a4d}
#kn .modal{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:30}
#kn .modal .box{background:#fff;border-radius:10px;width:min(1000px,94vw);height:92vh;display:flex;flex-direction:column;padding:12px 16px}
#kn .modal .ph{display:flex;align-items:center;gap:10px;margin-bottom:8px}
#kn .modal iframe{flex:1;border:1px solid #d5dde1;border-radius:4px;width:100%}
#kn #kn-busy{position:fixed;inset:0;background:rgba(6,38,51,.55);z-index:40;display:flex;align-items:center;justify-content:center}
#kn #kn-busy .bx{background:#fff;border-radius:12px;padding:26px 40px;min-width:360px;text-align:center}
#kn #kn-busy .t1{font-size:18px;font-weight:700;margin-top:12px}#kn #kn-busy .t2{color:#2e7d9a;font-weight:700;margin-top:6px}
#kn #kn-busy .sp{width:36px;height:36px;margin:0 auto;border:4px solid #e6ecef;border-top-color:#2e7d9a;border-radius:50%;animation:knspin .8s linear infinite}
@keyframes knspin{to{transform:rotate(360deg)}}
#kn .card.locked{opacity:.45;pointer-events:none;position:relative}
#kn select.st5{color:#0b5d1e;font-weight:800;border:2px solid #0b5d1e;background:#e6f4ea}
#kn option{color:#1d2a33;font-weight:400}
#kn option.st5{color:#0b5d1e;font-weight:800}
#kn .st5t{color:#0b5d1e;font-weight:800}
#kn .card.frozen{opacity:.6;pointer-events:none}
#kn .sendrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:10px 12px;background:#fff7e6;border:1px solid #f0c36d;border-radius:6px}
#kn .sendrow input{flex:1;min-width:280px;font-size:14px;padding:7px 9px}
#kn .lockhint{background:#fff6c7;border:1px solid #e0b000;color:#5a4300;border-radius:6px;padding:7px 10px;font-weight:600;margin-bottom:8px}
#kn .done{background:#e8f5ee;border:2px solid #2e9a6b}
#kn .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
#kn .erech{display:flex;gap:8px;align-items:center;margin-top:10px;padding:8px 10px;border:2px solid #b9c4ca;border-radius:6px;font-size:13px;color:#1d2a33;cursor:pointer}
#kn .erech.on{border-color:#5b3fa8;background:#f1ecfb}
#kn .erech input{width:auto;margin:0}
#kn .ebadge{display:inline-block;background:#5b3fa8;color:#fff;border-radius:4px;padding:1px 7px;font-size:11px;font-weight:700;margin-left:6px}
#kn .erow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;padding:6px 8px;border-radius:5px;background:#f5f7f8}
#kn .erow.on{background:#f1ecfb}
#kn .erow button{padding:4px 10px;font-size:12px}
</style>
<div id="kn">
 <nav class="top"><a href="index.html?tab=p">Preise</a><a href="index.html?tab=c">Eigenschaften</a><a href="index.html?tab=o">Offene Aufträge</a><a href="index.html?tab=s">Auftragssuche</a><a class="on" href="index.html?tab=n">Neuer Auftrag</a><a href="index.html?tab=l">Lagerbestand</a></nav>
 <div class="wrap"><div id="pdf-drop" title="PDF-Bestellung hierher ziehen oder klicken">📄 <b>Bestellung als PDF einlesen</b> – PDF hierher ziehen oder klicken · Kunde, Lieferadresse, Artikel und Bestellnummer werden ausgefüllt<input type="file" id="pdf-file" accept="application/pdf,.pdf" style="display:none"></div><div id="pdf-res" style="display:none"></div><div class="grid">

  <div class="card" id="c-kunde">
   <h2><span class="n">1</span>Kunde</h2>
   <div class="tabs"><button data-m="find" class="on">Bestehender Kunde</button><button data-m="new">Neuer Kunde</button></div>
   <div id="k-find">
    <input id="k-q" placeholder="Suche: Firma, Name, E-Mail, Kundennummer …">
    <div class="hits" id="k-hits" style="display:none"></div>
   </div>
   <div id="k-new" style="display:none">
    <div class="row"><div><label>Firma</label><input id="n-firma" data-max="50"></div><div><label>USt-ID</label><input id="n-vat" placeholder="z. B. DE123456789"></div></div>
    <div class="row"><div class="xs"><label>Anrede</label><select id="n-gender"><option value="">–</option><option value="male">Herr</option><option value="female">Frau</option><option value="diverse">Divers</option></select></div><div><label>Vorname</label><input id="n-vn"></div><div><label>Nachname</label><input id="n-nn"></div></div>
    <div class="row"><div><label>E-Mail *</label><input id="n-mail" type="email"></div><div><label>Telefon</label><input id="n-tel"></div></div>
    <div class="row"><div><label>Kundenklasse</label><select id="n-class"></select></div><div class="s"><label>Zahlungsziel (Tage)</label><input id="n-ziel" value="14"></div><div class="s"><label>Valuta (Tage)</label><input id="n-valuta" value="14"></div></div>
    <label class="erech" id="n-erech-l"><input type="checkbox" id="n-erech"><span><b>E-Rechnung (ZUGFeRD)</b> – Rechnung wird als PDF + XML erstellt (nur Firmenkunden)</span></label>
   </div>
   <div id="k-sel"></div>
  </div>

  <div class="card" id="c-addr">
   <h2><span class="n">2</span>Adressen</h2>
   <div class="muted" id="a-hint">Erst Kunde wählen oder neu anlegen.</div>
   <div id="a-form" style="display:none">
    <b>Rechnungsadresse</b>
    <div id="a-billsel" style="display:none;margin:4px 0 6px"><label>Rechnungsadresse wählen <span id="a-billcnt" class="muted"></span></label><select id="a-billdd" style="width:100%"></select></div>
    <div id="a-bill" data-mlabel="E-Mail für Rechnungen"></div>
    <div id="a-shipsel" style="display:none;margin-top:10px"><label>Lieferadresse wählen <span id="a-shipcnt" class="muted"></span></label><select id="a-shipdd" style="width:100%"></select></div>
    <label style="display:flex;gap:6px;align-items:center;margin-top:10px;font-size:13px;color:#1d2a33"><input type="checkbox" id="a-same" checked style="width:auto"> Lieferadresse = Rechnungsadresse</label>
    <div id="a-shipmailwrap"><label>E-Mail für Lieferschein / Versand</label><input id="a-shipmail" type="email" placeholder="leer = wie Rechnungs-E-Mail"></div>
    <div id="a-shipwrap" style="display:none;margin-top:6px"><b>Lieferadresse</b><div id="a-ship" data-mlabel="E-Mail für Lieferschein / Versand"></div><label id="a-shipnewl" style="display:none;gap:6px;align-items:center;margin-top:6px;font-size:12px;color:#1d2a33"><input type="checkbox" id="a-shipnew" style="width:auto"> Änderungen nur für diesen Auftrag (als neue Lieferadresse anlegen, die hinterlegte bleibt unverändert)</label></div>
   </div>
  </div>

  <div class="card full" id="c-pos">
   <h2><span class="n">3</span>Artikel</h2><div class="lockhint" id="p-lock">Erst oben einen Kunden auswählen oder neu anlegen.</div>
   <div style="position:relative;max-width:620px"><input id="p-q" placeholder="Artikel suchen: Artikelnummer, Name, EAN …"><div class="hits" id="p-hits" style="display:none;position:absolute;left:0;right:0;background:#fff;z-index:5"></div></div>
   <table style="margin-top:10px"><thead><tr><th>Nr.</th><th>Artikel</th><th class="r" style="width:80px">Menge</th><th class="r" style="width:110px">Einzelpreis netto</th><th class="r" style="width:110px">Einzelpreis brutto</th><th class="r" style="width:80px">Rabatt %</th><th class="r" style="width:110px">Summe</th><th style="width:30px"></th></tr></thead><tbody id="p-body"></tbody>
   <tfoot><tr><td colspan="4" class="r">Versandkosten netto / brutto</td><td class="r"><input id="p-shipn" value="0,00" style="width:90px;text-align:right"></td><td></td><td class="r"><input id="p-ship" value="0" style="width:90px;text-align:right"></td><td></td></tr>
   <tr class="tot"><td colspan="6" class="r">Gesamt netto</td><td class="r" id="p-totaln">0,00 €</td><td></td></tr>
   <tr class="tot"><td colspan="6" class="r">MwSt. 19 %</td><td class="r" id="p-totalv">0,00 €</td><td></td></tr>
   <tr class="tot"><td colspan="6" class="r">Gesamt brutto</td><td class="r" id="p-total">0,00 €</td><td></td></tr></tfoot></table>
  </div>

  <div class="card full" id="c-fin">
   <h2><span class="n">4</span>Abschließen</h2>
   <div class="row">
    <div><label>Art</label><select id="f-type"><option value="7">Angebot</option><option value="1">Auftrag</option></select></div>
    <div><label>Zahlungsart</label><select id="f-pay"></select></div>
    <div><label>Versand</label><select id="f-ship"></select></div>
    <div><label>Status</label><select id="f-status"></select></div>
    <div><label id="f-ref-l"><b>Externe Bestell-ID</b> (Bestellnummer des Kunden)</label><input id="f-ref" placeholder="Bestellnummer des Kunden, falls vorhanden" style="border:2px solid #d68a00;font-weight:600;padding:6px 8px"></div>
   </div>
   <label style="font-weight:700;color:#173f52">Freitext auf den Dokumenten (Angebot, Auftragsbestätigung, Lieferschein, Rechnung)</label><textarea id="f-doctext" rows="3" placeholder="z. B. Sondermaß 155 x 100 cm · Lieferung an Tor 3 · Ihre Ansprechpartnerin Frau Müller"></textarea>
   <label>Notiz zum Auftrag (optional, intern – erscheint nicht auf Dokumenten)</label><textarea id="f-note" rows="2"></textarea>
   <div class="actions" id="f-actions"><button class="ok" id="f-go" style="font-size:15px;padding:10px 22px">Angebot erstellen</button><button class="sec" id="f-reset">Alles leeren</button></div>
   <div class="msg" id="f-msg"></div>
  </div>

  <div class="card full done" id="c-done" style="display:none"></div>
 </div></div>
</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);

  /* ---------- Stammdaten ---------- */
  let CTRY = {}, PAYS = [], SHIPS = [], CLASSES = {}, STATUSES = [];
  try {
    const [c, p, s, cl, st] = await Promise.all([api('/rest/orders/shipping/countries'), api('/rest/payments/methods'), api('/rest/orders/shipping/presets'), api('/rest/accounts/contacts/classes'), api('/rest/orders/statuses?itemsPerPage=250')]);
    arr(c).forEach(x => CTRY[x.id] = x.isoCode2);
    PAYS = arr(p).filter(x => x.pluginKey === 'plenty' && ['INVOICE', 'PREPAYMENT'].includes(x.paymentKey)).sort((a, b) => (a.paymentKey === 'INVOICE' ? 0 : 1) - (b.paymentKey === 'INVOICE' ? 0 : 1));
    SHIPS = arr(s).filter(x => x && x.id);
    CLASSES = cl || {};
    STATUSES = arr(st).map(x => ({ id: x.statusId, name: (x.names && (x.names.de || x.names.en)) || x.statusId }));
  } catch (e) { $('#f-msg').innerHTML = '<span class="err">Stammdaten konnten nicht geladen werden: ' + esc(e.message) + '</span>'; }
  const PAYNAME = { INVOICE: 'Rechnung', PREPAYMENT: 'Vorkasse', CASH: 'Barzahlung', PAYPAL: 'PayPal', COD: 'Nachnahme', DEBIT: 'Lastschrift' };
  $('#f-pay').innerHTML = PAYS.map(p => `<option value="${p.id}"${p.paymentKey === 'INVOICE' ? ' selected' : ''}>${esc(PAYNAME[p.paymentKey] || p.name)}</option>`).join('');
  $('#f-ship').innerHTML = SHIPS.map(s => `<option value="${s.id}">${esc(s.backendName)}</option>`).join('');
  $('#n-class').innerHTML = Object.entries(CLASSES).map(([id, n]) => `<option value="${id}"${id == 2 ? ' selected' : ''}>${esc(n)}</option>`).join('');
  // E-Rechnung: Kundenklasse „ZUGFeRD-Format …“ → Plenty nimmt dafür automatisch die E-Rechnungs-Vorlage (426)
  const ZUG = Number(Object.keys(CLASSES).find(id => /zugferd|e-?rechnung/i.test(CLASSES[id]))) || 0;
  const B2B = CLASSES[2] ? 2 : Number(Object.keys(CLASSES)[0]) || 1;
  const isZug = cid => !!ZUG && Number(cid) === ZUG;
  const syncErech = () => { const on = isZug($('#n-class').value); $('#n-erech').checked = on; $('#n-erech-l').classList.toggle('on', on); };
  if (!ZUG) $('#n-erech-l').style.display = 'none';
  $('#n-erech').onchange = () => { $('#n-class').value = String($('#n-erech').checked ? ZUG : B2B); syncErech(); };
  $('#n-class').addEventListener('change', syncErech);
  const ctryOpts = sel => Object.entries(CTRY).map(([id, iso]) => [id, CNAME(iso) + ' (' + iso + ')']).sort((a, b) => a[1].localeCompare(b[1], 'de')).map(([id, n]) => `<option value="${id}"${id == sel ? ' selected' : ''}>${esc(n)}</option>`).join('');
  let ORDER = null, EDIT = false;
  const markSt = sel => sel && sel.classList.toggle('st5', sel.value === '5');
  const isPre = () => ((PAYS.find(p => String(p.id) === String($('#f-pay').value)) || {}).paymentKey) === 'PREPAYMENT';
  function fillStatus() {
    const t = $('#f-type').value;
    const ids = t === '7' ? ['2'] : isPre() ? ['3'] : ['4', '5'];
    const def = ids.includes('5') ? '5' : ids[0];
    $('#f-status').innerHTML = ids.map(i => { const s = STATUSES.find(x => String(x.id) === i); const nm = String(s ? s.name : '').replace(/^\s*[\d.]+\s*\|\s*/, ''); return `<option value="${i}"${i === '5' ? ' class="st5"' : ''}${i === def ? ' selected' : ''}>${i} | ${esc(nm)}</option>`; }).join('');
    markSt($('#f-status'));
    if (!EDIT) $('#f-go').textContent = t === '7' ? 'Angebot erstellen' : 'Auftrag erstellen';
    $('#f-ref-l').innerHTML = '<b style="color:#c00000">Externe Bestell-ID</b>';
  }
  $('#f-type').onchange = fillStatus;
  $('#f-status').onchange = () => markSt($('#f-status'));
  fillStatus();
  // Vorkasse: nur Status 3, keine Zahlungsziele
  function payTerms() {
    const pre = isPre();
    root.querySelectorAll('#n-ziel,#n-valuta').forEach(i => i.closest('.s').style.display = pre ? 'none' : '');
    const et = $('#e-terms'); if (et) et.style.display = pre ? 'none' : '';
  }
  $('#f-pay').onchange = () => { fillStatus(); payTerms(); };

  /* ---------- Adressformular ---------- */
  const AF = [['name1', 'Firma', 50], ['name2', 'Vorname', 50], ['name3', 'Nachname', 50], ['name4', 'Namenszusatz', 50], ['address1', 'Straße', 50], ['address2', 'Hausnr.', 10], ['address3', 'Adresszusatz', 50], ['postalCode', 'PLZ', 10], ['town', 'Ort', 40]];
  function splitFirm(n) { // max. 50 Zeichen je Feld: Rest in den Namenszusatz (z. B. „… für Materialien und Energie GmbH“)
    n = String(n || '').trim(); if (n.length <= 50) return [n, ''];
    let i = n.search(/\s(für|fuer|der|des|und)\s/i); if (i < 8 || i > 50) i = n.lastIndexOf(' ', 50);
    return [n.slice(0, i).trim(), n.slice(i).trim()];
  }
  const pdfAddr = a => { if (!a) return a; const [n1, n4] = splitFirm(a.name1); return Object.assign({}, a, { name1: n1 }, n4 && !a.name4 ? { name4: n4 } : {}); };
  function addrForm(el, a = {}) {
    const f = k => AF.find(x => x[0] === k);
    const val = k => k === 'email' ? (a.email || ((a.options || []).find(o => o.typeId == 5) || {}).value || '') : (a[k] || '');
    const inp = k => { const [key, l, max] = f(k); return `<div${key === 'address2' || key === 'postalCode' ? ' class="s"' : ''}><label>${l}</label><input data-k="${key}" data-max="${max}" value="${esc(val(key))}"${key === 'email' ? ' type="email"' : ''}></div>`; };
    el.innerHTML = `<div class="row">${inp('name1')}</div><div class="row">${inp('name2')}${inp('name3')}</div><div class="row">${inp('address1')}${inp('address2')}</div><div class="row">${inp('address3')}${inp('name4')}</div><div class="row">${inp('postalCode')}${inp('town')}<div><label>Land</label><select data-k="countryId">${ctryOpts(a.countryId || 1)}</select></div></div><div class="row"><div><label>${esc(el.dataset.mlabel || 'E-Mail')}</label><input data-k="email" type="email" value="${esc(a.email || ((a.options || []).find(o => o.typeId == 5) || {}).value || '')}"></div></div>`;
    el.querySelectorAll('input[data-max]').forEach(i => i.oninput = () => i.classList.toggle('bad', i.value.length > +i.dataset.max));
  }
  const readAddr = el => { const o = {}; el.querySelectorAll('[data-k]').forEach(i => o[i.dataset.k] = i.dataset.k === 'countryId' ? Number(i.value) : i.value.trim()); return o; };
  function addrErrors(a, label) {
    const e = [];
    if (!a.name1 && !a.name2 && !a.name3) e.push(label + ': Name/Firma fehlt');
    if (!a.address1) e.push(label + ': Straße fehlt');
    if (!a.address2 && !/packstation|postfiliale/i.test(a.address1)) e.push(label + ': Hausnummer fehlt');
    if (!a.postalCode) e.push(label + ': PLZ fehlt');
    if (!a.town) e.push(label + ': Ort fehlt');
    if ((CTRY[a.countryId] || 'DE') === 'DE' && a.postalCode && !/^\d{5}$/.test(a.postalCode)) e.push(label + ': PLZ muss 5-stellig sein');
    AF.forEach(([k, l, m]) => { if ((a[k] || '').length > m) e.push(label + ': ' + l + ' zu lang'); });
    return e;
  }
  $('#a-same').onchange = () => { const dd = $('#a-shipdd'); if (dd && CUST && MODE === 'find') { if ($('#a-same').checked) dd.value = 'same'; else if (dd.value === 'same') { dd.value = 'new'; CUST.shipId = null; CUST.ship = null; } } $('#a-shipwrap').style.display = $('#a-same').checked ? 'none' : ''; $('#a-shipmailwrap').style.display = $('#a-same').checked ? '' : 'none'; if (!$('#a-same').checked && !$('#a-ship').innerHTML) addrForm($('#a-ship'), readAddr($('#a-bill'))); };

  /* ---------- Kunde ---------- */
  let MODE = 'find', CUST = null; // CUST = {contactId, name, email, billId, shipId}
  root.querySelectorAll('#c-kunde .tabs button').forEach(b => b.onclick = () => {
    MODE = b.dataset.m; root.querySelectorAll('#c-kunde .tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#k-find').style.display = MODE === 'find' ? '' : 'none'; $('#k-new').style.display = MODE === 'new' ? '' : 'none';
    if (MODE === 'new') { CUST = null; $('#a-shipsel').style.display = 'none'; $('#a-billsel').style.display = 'none'; $('#k-sel').innerHTML = ''; $('#a-hint').style.display = 'none'; $('#a-form').style.display = ''; addrForm($('#a-bill'), { name1: $('#n-firma').value, name2: $('#n-vn').value, name3: $('#n-nn').value, countryId: 1 }); }
    else { $('#a-form').style.display = CUST ? '' : 'none'; $('#a-hint').style.display = CUST ? 'none' : ''; }
    gate();
  });
  // Firma/Name aus „Neuer Kunde“ in Rechnungsadresse übernehmen, solange dort noch nichts anderes steht
  [['n-firma', 'name1'], ['n-vn', 'name2'], ['n-nn', 'name3'], ['n-mail', 'email']].forEach(([id, k]) => { $('#' + id).addEventListener('input', () => { const i = $('#a-bill').querySelector(`[data-k="${k}"]`); if (i && (!i.value || i.dataset.auto)) { i.value = $('#' + id).value; i.dataset.auto = '1'; } }); });

  let kt;
  $('#k-q').oninput = () => { clearTimeout(kt); kt = setTimeout(findCustomer, 350); };
  async function findCustomer() {
    const q = $('#k-q').value.trim(); const box = $('#k-hits');
    if (q.length < 2) { box.style.display = 'none'; return; }
    box.style.display = ''; box.innerHTML = '<div class="hit muted">Suche …</div>';
    try {
      const j = await api('/rest/accounts/contacts?itemsPerPage=15&with=accounts,options&fullText=' + encodeURIComponent(q));
      const list = j.entries || [];
      if (!list.length) { box.innerHTML = '<div class="hit muted">Kein Kunde gefunden – oben auf „Neuer Kunde“ wechseln.</div>'; return; }
      box.innerHTML = list.map(c => {
        const comp = (c.accounts || []).map(a => a.companyName).filter(Boolean).join(', ');
        const mail = c.email || ((c.options || []).find(o => o.typeId == 2) || {}).value || '';
        return `<div class="hit" data-id="${c.id}"><b>${esc(comp || ((c.firstName || '') + ' ' + (c.lastName || '')).trim() || '(ohne Name)')}</b>${comp && (c.firstName || c.lastName) ? ' · ' + esc(c.firstName + ' ' + c.lastName) : ''}${isZug(c.classId) ? '<span class="ebadge">E-Rechnung</span>' : ''}<br><small>Kunde ${c.id}${mail ? ' · ' + esc(mail) : ''}${c.lastOrderAt ? ' · letzte Bestellung ' + esc(c.lastOrderAt.slice(0, 10)) : ''}</small></div>`;
      }).join('');
      box.querySelectorAll('.hit[data-id]').forEach(h => h.onclick = () => pickCustomer(list.find(c => c.id == h.dataset.id)));
    } catch (e) { box.innerHTML = '<div class="hit err">' + esc(e.message) + '</div>'; }
  }
  async function pickCustomer(c) {
    $('#k-hits').style.display = 'none';
    const [bills, ships] = await Promise.all([api(`/rest/accounts/contacts/${c.id}/addresses?typeId=1`).catch(() => []), api(`/rest/accounts/contacts/${c.id}/addresses?typeId=2`).catch(() => [])]);
    const b = arr(bills)[0] || {}, s = arr(ships)[0] || b;
    const comp = (c.accounts || []).map(a => a.companyName).filter(Boolean).join(', ');
    const mail = c.email || ((b.options || []).find(o => o.typeId == 5) || {}).value || '';
    const acc = (c.accounts || [])[0] || null;
    const ziel = acc ? acc.timeForPaymentAllowedDays : c.timeForPaymentAllowedDays;
    const valuta = acc ? acc.valuta : c.valuta;
    CUST = { contactId: c.id, accountId: acc ? acc.id : null, name: comp || (c.firstName + ' ' + c.lastName).trim(), email: mail, billId: b.id || null, shipId: s.id || null, bill: b, ship: s, ziel: Number(ziel) || 0, valuta: Number(valuta) || 0, classId: Number(c.classId) || 0 };
    $('#k-sel').innerHTML = `<div class="sel"><b>✔ ${esc(CUST.name || 'Kunde ' + c.id)}</b> <span class="muted">· Kunde ${c.id}${mail ? ' · ' + esc(mail) : ''}</span> <a href="#" id="k-clear" style="float:right">ändern</a>
      <div class="row" id="e-terms" style="margin-top:6px"><div class="s"><label>Zahlungsziel (Tage)</label><input id="e-ziel" value="${CUST.ziel || ''}" placeholder="z. B. 14"${CUST.ziel ? '' : ' class="bad"'}></div><div class="s"><label>Valuta (Tage)</label><input id="e-valuta" value="${CUST.valuta || ''}" placeholder="z. B. 14"${CUST.valuta ? '' : ' class="bad"'}></div><div style="align-self:end" class="muted">${acc ? 'gespeichert bei Firma „' + esc(acc.companyName) + '“' : 'gespeichert beim Kontakt'}${CUST.ziel ? '' : ' · <b style="color:#c00000">noch nicht hinterlegt</b>'}</div></div></div>`;
    root.querySelectorAll('#e-ziel,#e-valuta').forEach(i => i.oninput = () => i.classList.toggle('bad', !(num(i.value) > 0)));
    if (ZUG) { const er = document.createElement('div'); er.id = 'e-erech'; $('#k-sel .sel').appendChild(er); renderErech(); }
    $('#k-clear').onclick = e => { e.preventDefault(); $('#a-billsel').style.display = 'none'; OFFERS = []; OFFER_SRC = null; offerBanner(); CUST = null; $('#a-shipsel').style.display = 'none'; HIST = {}; HIST_FOR = null; renderPos(); $('#k-sel').innerHTML = ''; $('#a-form').style.display = 'none'; $('#a-hint').style.display = ''; $('#k-q').focus(); gate(); };
    gate(); payTerms(); loadHist(CUST);
    $('#a-hint').style.display = 'none'; $('#a-form').style.display = '';
    addrForm($('#a-bill'), b);
    const same = !s.id || s.id === b.id;
    $('#a-same').checked = same; $('#a-shipwrap').style.display = same ? 'none' : '';
    if (!same) addrForm($('#a-ship'), s); else $('#a-ship').innerHTML = '';
    $('#a-shipmailwrap').style.display = same ? '' : 'none'; $('#a-shipmail').value = '';
    CUST.bills = arr(bills).filter(x => x && x.id); billSelect();
    CUST.ships = arr(ships).filter(x => x && x.id && x.id !== b.id);
    shipSelect(same ? 'same' : String(s.id));
  }
  // Mehrere hinterlegte Lieferadressen (Filialen usw.) zur Auswahl
  const adrLabel = a => [a.name1, [a.name2, a.name3].filter(Boolean).join(' '), [a.address1, a.address2].filter(Boolean).join(' '), [a.postalCode, a.town].filter(Boolean).join(' '), a.countryId && a.countryId != 1 ? CNAME(CTRY[a.countryId] || '') : ''].filter(Boolean).join(' · ');
  function billSelect() {
    const box = $('#a-billsel'), dd = $('#a-billdd'), L = (CUST && CUST.bills) || [];
    if (!CUST || MODE !== 'find' || L.length < 2) { box.style.display = 'none'; return; }
    box.style.display = '';
    $('#a-billcnt').textContent = `(${L.length} hinterlegt)`;
    dd.innerHTML = L.map(a => `<option value="${a.id}">${esc(adrLabel(a))}</option>`).join('');
    dd.value = String(CUST.billId);
    dd.onchange = () => { const a = L.find(x => String(x.id) === dd.value); if (!a) return; CUST.billId = a.id; CUST.bill = a; addrForm($('#a-bill'), a); };
  }
  const sameAdr = (a, p) => { if (!a || !p) return false; const st = x => String(x || '').toLowerCase().replace(/stra(ss|ß)e|str\.?/g, 'str').replace(/[^a-z0-9äöü]/g, '').slice(0, 8); return st(a.address1) === st(p.address1) && (String(a.postalCode || '') === String(p.postalCode || '') || String(a.town || '').toLowerCase() === String(p.town || '').toLowerCase()); };
  function shipSelect(val) {
    const box = $('#a-shipsel'), dd = $('#a-shipdd'), L = (CUST && CUST.ships) || [];
    if (!CUST || MODE !== 'find') { box.style.display = 'none'; return; }
    box.style.display = '';
    $('#a-shipcnt').textContent = L.length ? `(${L.length} hinterlegt)` : '(keine eigene hinterlegt)';
    dd.innerHTML = `<option value="same">= Rechnungsadresse</option>` + L.map(a => `<option value="${a.id}">${esc(adrLabel(a))}</option>`).join('') + `<option value="new">➕ neue Lieferadresse eingeben</option>`;
    dd.value = val && [...dd.options].some(o => o.value === val) ? val : 'same';
    dd.onchange = () => {
      const v = dd.value;
      $('#a-shipnew').checked = false;
      if (v === 'same') { $('#a-same').checked = true; $('#a-shipwrap').style.display = 'none'; $('#a-ship').innerHTML = ''; $('#a-shipmailwrap').style.display = ''; return; }
      $('#a-same').checked = false; $('#a-shipwrap').style.display = ''; $('#a-shipmailwrap').style.display = 'none';
      if (v === 'new') { CUST.shipId = null; CUST.ship = null; addrForm($('#a-ship'), { countryId: 1 }); $('#a-shipnewl').style.display = 'none'; }
      else { const a = L.find(x => String(x.id) === v); CUST.shipId = a.id; CUST.ship = a; addrForm($('#a-ship'), a); $('#a-shipnewl').style.display = 'flex'; }
    };
    $('#a-shipnewl').style.display = dd.value !== 'same' && dd.value !== 'new' ? 'flex' : 'none';
  }

  // E-Rechnung beim bestehenden Kunden anzeigen und umstellen (Kundenklasse am Kontakt)
  function renderErech() {
    const el = $('#e-erech'); if (!el || !CUST) return;
    const on = isZug(CUST.classId);
    el.className = 'erow' + (on ? ' on' : '');
    el.innerHTML = on
      ? `<b>📄 E-Rechnung (ZUGFeRD): ja</b><span class="muted">– Rechnung als PDF + XML</span><button class="sec" id="e-erech-b" style="margin-left:auto">auf normale Rechnung umstellen</button>`
      : `<span>Rechnung: normale PDF <span class="muted">(Klasse ${esc(CLASSES[CUST.classId] || CUST.classId || '–')})</span></span><button id="e-erech-b" style="margin-left:auto;background:#5b3fa8">auf E-Rechnung (ZUGFeRD) umstellen</button>`;
    $('#e-erech-b').onclick = async () => {
      const to = on ? B2B : ZUG;
      if (!confirm(on ? 'Kunde ' + CUST.contactId + ' wieder auf normale PDF-Rechnung umstellen?\n(Kundenklasse „' + (CLASSES[B2B] || B2B) + '“)' : 'Kunde ' + CUST.contactId + ' auf E-Rechnung (ZUGFeRD) umstellen?\nAlle künftigen Rechnungen kommen dann als E-Rechnung.')) return;
      try {
        busy('Stelle Kunden um …', CLASSES[to] || to);
        await api('/rest/accounts/contacts/' + CUST.contactId, { method: 'PUT', body: JSON.stringify({ classId: to }) });
        const chk = await api('/rest/accounts/contacts/' + CUST.contactId);
        busy(false);
        CUST.classId = Number(chk.classId) || to;
        if (CUST.classId !== to) throw new Error('Plenty hat die Kundenklasse nicht übernommen');
        renderErech();
      } catch (e) { busy(false); alert('Fehler: ' + e.message); }
    };
  }

  /* ---------- Sperre: erst Kunde, dann Artikel ---------- */
  function custReady() {
    if (MODE === 'find') return !!CUST;
    return !!$('#n-mail').value.trim() && !!($('#n-firma').value.trim() || $('#n-nn').value.trim());
  }
  function applyState() {
    $('#c-kunde').classList.toggle('frozen', !!ORDER);
    ['#c-addr', '#c-pos', '#c-fin'].forEach(s => $(s).classList.toggle('frozen', !!ORDER && !EDIT));
    $('#f-actions').style.display = ORDER && !EDIT ? 'none' : '';
    $('#f-reset').style.display = ORDER ? 'none' : '';
    $('#f-type').disabled = !!ORDER;
    if (ORDER) { $('#c-pos').classList.remove('locked'); $('#c-fin').classList.remove('locked'); $('#p-lock').style.display = 'none'; $('#p-q').disabled = false; $('#f-go').disabled = false; }
    if (EDIT) $('#f-go').textContent = '💾 Änderungen speichern';
  }
  function gate() {
    if (ORDER) return applyState();
    const ok = custReady();
    $('#c-pos').classList.toggle('locked', !ok); $('#c-fin').classList.toggle('locked', !ok);
    $('#p-lock').style.display = ok ? 'none' : '';
    $('#p-lock').textContent = MODE === 'new' ? 'Erst E-Mail und Firma oder Nachname des neuen Kunden eintragen.' : 'Erst oben einen Kunden auswählen oder neu anlegen.';
    $('#p-q').disabled = !ok; $('#f-go').disabled = !ok;
  }
  ['n-mail', 'n-firma', 'n-nn'].forEach(id => $('#' + id).addEventListener('input', gate));
  // Hinweis sichtbar lassen, obwohl die Karte gesperrt ist
  $('#p-lock').style.gridColumn = '1/-1'; $('#c-pos').parentNode.insertBefore($('#p-lock'), $('#c-pos'));

  /* ---------- Positionen ---------- */
  // Letzte Preise je Artikel für den gewählten Kunden (aus seinen alten Aufträgen/Angeboten)
  let HIST = {}, HIST_FOR = null, OFFERS = [], OFFER_SRC = null;
  async function loadHist(c) {
    HIST = {}; HIST_FOR = c ? c.contactId : null; if (!c) return renderPos();
    try {
      const L = [];
      for (let pg = 1; pg <= 4; pg++) {
        const j = await api(`/rest/orders?contactId=${c.contactId}&itemsPerPage=100&page=${pg}&sortBy=id&sortOrder=desc&with[]=orderReferences&with[]=comments`);
        L.push(...(j.entries || [])); if (j.isLastPage !== false || !(j.entries || []).length) break;
      }
      if (HIST_FOR !== c.contactId) return;
      const kids = new Set(L.flatMap(o => (o.orderReferences || []).filter(r => r.referenceType === 'parent').map(r => Number(r.referenceOrderId))));
      OFFERS = L.filter(o => o.typeId === 7 && !kids.has(o.id)).slice(0, 8); renderOffers();
      L.filter(o => [1, 7].includes(o.typeId)).forEach(o => {
        const dt = ((o.dates || []).find(d => d.typeId == 2) || {}).date || o.createdAt || '';
        (o.orderItems || []).filter(i => i.itemVariationId > 0 && [1, 2, 3].includes(i.typeId)).forEach(i => {
          const a = (i.amounts || []).find(x => x.isSystemCurrency) || (i.amounts || [])[0]; if (!a) return;
          const d = a.isPercentage ? (Number(a.discount) || 0) : 0;
          const net = Number(a.priceNet ?? a.priceOriginalNet ?? 0), gr = Number(a.priceGross ?? a.priceOriginalGross ?? 0);
          if (!(net > 0 || gr > 0)) return;
          (HIST[i.itemVariationId] = HIST[i.itemVariationId] || []).push({ oid: o.id, offer: o.typeId === 7, date: String(dt).slice(0, 10), qty: Number(i.quantity) || 0, net: net * (1 - d / 100), gross: gr * (1 - d / 100), disc: d });
        });
      });
      Object.values(HIST).forEach(a => a.sort((x, y) => y.oid - x.oid));
    } catch (e) { HIST = {}; }
    renderPos();
  }
  // Offene Angebote des Kunden (Angebot ohne daraus erstellten Auftrag) → mit einem Klick als Auftrag übernehmen
  function renderOffers() {
    const sel = $('#k-sel .sel'); if (!sel) return;
    let box = $('#e-offers'); if (!box) { box = document.createElement('div'); box.id = 'e-offers'; sel.appendChild(box); }
    if (!OFFERS.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="offers"><b>📄 ${OFFERS.length === 1 ? '1 offenes Angebot' : OFFERS.length + ' offene Angebote'}</b>` + OFFERS.map(o => {
      const am = (o.amounts || []).find(a => a.isSystemCurrency) || (o.amounts || [])[0] || {};
      const dt = (((o.dates || []).find(d => d.typeId == 2) || {}).date || o.createdAt || '').slice(0, 10);
      const n = (o.orderItems || []).filter(i => i.itemVariationId > 0).length;
      return `<div class="off"><span>Angebot <b>${o.id}</b> vom ${dDE(dt)} · ${n} Pos. · ${eur(am.invoiceTotal ?? am.grossTotal ?? 0)}</span><a href="/plenty/terra/order/order-ui/${o.id}" target="_blank" rel="noopener">ansehen</a><button data-off="${o.id}">→ als Auftrag übernehmen</button></div>`;
    }).join('') + '</div>';
    box.querySelectorAll('[data-off]').forEach(b => b.onclick = () => applyOffer(OFFERS.find(o => o.id == b.dataset.off)));
  }
  async function applyOffer(o) {
    if (!o) return;
    if (POS.length && !confirm('Die Artikel unten werden durch die Positionen aus Angebot ' + o.id + ' ersetzt. Weiter?')) return;
    const its = (o.orderItems || []).filter(i => i.itemVariationId > 0 && [1, 2, 3].includes(i.typeId));
    let nums = {}; try { const j = await api('/rest/items/variations?itemsPerPage=100&id=' + its.map(i => i.itemVariationId).join(',')); (j.entries || []).forEach(v => nums[v.id] = v); } catch (e) {}
    POS = its.map(i => { const a = (i.amounts || []).find(x => x.isSystemCurrency) || i.amounts[0] || {}; const v = nums[i.itemVariationId] || {}; return { vid: i.itemVariationId, itemId: v.itemId, number: v.number || String(i.itemVariationId), name: String(i.orderItemName || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'"), qty: Number(i.quantity) || 1, price: Number(a.priceOriginalGross) || 0, disc: a.isPercentage ? Number(a.discount) || 0 : 0 }; });
    const sh = (o.orderItems || []).find(i => i.typeId === 6); $('#p-ship').value = fmt(sh ? Number(((sh.amounts || [])[0] || {}).priceOriginalGross) || 0 : 0); $('#p-ship').oninput();
    const prop = t => ((o.properties || []).find(p => p.typeId == t) || {}).value;
    if (prop(3) && [...$('#f-pay').options].some(x => x.value == prop(3))) $('#f-pay').value = prop(3);
    if (prop(2) && [...$('#f-ship').options].some(x => x.value == prop(2))) $('#f-ship').value = prop(2);
    $('#f-ref').value = prop(7) || $('#f-ref').value;
    const dt = (o.comments || []).map(c => String(c.text || '')).find(t => t.startsWith(DOCTAG)); if (dt) $('#f-doctext').value = dt.slice(DOCTAG.length);
    const shipRel = ((o.addressRelations || []).find(r => r.typeId == 2) || {}).addressId, dd = $('#a-shipdd');
    if (shipRel && dd && CUST) { if (shipRel === CUST.billId) dd.value = 'same'; else if ([...dd.options].some(x => x.value == shipRel)) dd.value = String(shipRel); dd.onchange && dd.onchange(); }
    $('#f-type').value = '1'; fillStatus();
    OFFER_SRC = o.id; renderPos(); gate(); offerBanner();
    $('#c-pos').scrollIntoView({ behavior: 'smooth' });
  }
  function offerBanner() {
    let b = $('#p-offer'); if (!b) { b = document.createElement('div'); b.id = 'p-offer'; $('#c-pos h2').after(b); }
    b.innerHTML = OFFER_SRC ? `<div class="offban">📄 Auftrag aus <b>Angebot ${OFFER_SRC}</b> – Mengen und Preise können noch angepasst werden. Beim Erstellen wird der Auftrag mit dem Angebot verknüpft (wie „Auftrag aus Angebot“ in Plenty). <a href="#" data-unoff>Verknüpfung lösen</a></div>` : '';
    const u = b.querySelector('[data-unoff]'); if (u) u.onclick = e => { e.preventDefault(); OFFER_SRC = null; offerBanner(); };
  }
  const dDE = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(2, 4) : '';
  function lastPriceHtml(p) {
    const h = HIST[p.vid]; if (!CUST || !h || !h.length) return CUST && HIST_FOR === CUST.contactId ? '<div class="lp old">noch nie an diesen Kunden verkauft</div>' : '';
    const l = h[0], same = Math.abs(l.gross - p.price) < 0.005;
    const more = h.slice(1, 3).map(x => `${eur(x.net)} (${dDE(x.date)})`).join(' · ');
    return `<div class="lp">Letzter Preis: <b>${eur(l.net)} netto</b> / ${eur(l.gross)} brutto · ${l.qty} Stk · ${l.offer ? 'Angebot' : 'Auftrag'} ${l.oid} vom ${dDE(l.date)}${same ? ' ✔' : ` <button data-lp title="Diesen Preis übernehmen">übernehmen</button>`}${more ? `<span class="old"> · davor ${more}</span>` : ''}</div>`;
  }
  let POS = [];
  let pt;
  $('#p-q').oninput = () => { clearTimeout(pt); pt = setTimeout(findItem, 300); };
  $('#p-q').onkeydown = e => { if (e.key === 'Escape') $('#p-hits').style.display = 'none'; };
  async function findItem() {
    const q = $('#p-q').value.trim(); const box = $('#p-hits');
    if (q.length < 2) { box.style.display = 'none'; return; }
    box.style.display = ''; box.innerHTML = '<div class="hit muted">Suche …</div>';
    const w = '&with=variationSalesPrices,variationBarcodes,images&isActive=true&itemsPerPage=20';
    try {
      const reqs = [api('/rest/items/variations?numberFuzzy=' + encodeURIComponent(q) + w), api('/rest/items/variations?itemName=' + encodeURIComponent(q) + w)];
      if (/^\d{8,14}$/.test(q)) reqs.push(api('/rest/items/variations?barcode=' + q + w));
      const res = await Promise.all(reqs.map(p => p.catch(() => ({ entries: [] }))));
      const seen = new Set(); const list = [];
      res.forEach(r => (r.entries || []).forEach(v => { if (!seen.has(v.id)) { seen.add(v.id); list.push(v); } }));
      if (!list.length) { box.innerHTML = '<div class="hit muted">Nichts gefunden.</div>'; return; }
      box.innerHTML = list.slice(0, 25).map(v => `<div class="hit" data-id="${v.id}"><b>${esc(v.number)}</b> · ${esc(v.name || v.itemId)}<br><small>${eur(priceOf(v))} brutto${HIST[v.id] ? ` · <b style="color:#5b3fa8">zuletzt ${eur(HIST[v.id][0].net)} netto (${dDE(HIST[v.id][0].date)})</b>` : ''}</small></div>`).join('');
      box.querySelectorAll('.hit[data-id]').forEach(h => h.onclick = () => { addPos(list.find(v => v.id == h.dataset.id)); box.style.display = 'none'; $('#p-q').value = ''; $('#p-q').focus(); });
    } catch (e) { box.innerHTML = '<div class="hit err">' + esc(e.message) + '</div>'; }
  }
  function priceOf(v) {
    for (const id of PRICE_IDS) { const p = (v.variationSalesPrices || []).find(x => x.salesPriceId == id); if (p && Number(p.price) > 0) return Number(p.price); }
    return 0;
  }
  async function addPos(v) {
    let name = v.name;
    if (!name) { try { const it = await api('/rest/items/' + v.itemId); name = ((it.texts || []).find(t => t.lang === 'de') || {}).name1 || ''; } catch (e) {} }
    // gleicher Artikel = eigene Position (z. B. Staffelpreise 10 / 20 Stück im Angebot)
    POS.push({ vid: v.id, itemId: v.itemId, number: v.number, name: name || v.number, qty: 1, price: priceOf(v), disc: 0 });
    renderPos(); gate();
  }
  function renderPos() {
    $('#p-body').innerHTML = POS.map((p, i) => `<tr data-i="${i}"${p.pdf === 'unsicher' ? ' class="pdfuns" title="Aus PDF unsicher zugeordnet – bitte prüfen"' : ''}><td><b>${esc(p.number)}</b></td><td><input data-f="name" value="${esc(p.name)}">${lastPriceHtml(p)}</td><td class="r"><input data-f="qty" value="${p.qty}" style="text-align:right"></td><td class="r"><input data-f="net" value="${fmt(p.price / VAT)}" style="text-align:right"></td><td class="r"><input data-f="price" value="${fmt(p.price)}" style="text-align:right"></td><td class="r"><input data-f="disc" value="${String(p.disc).replace('.', ',')}" style="text-align:right"></td><td class="r" data-sum>${eur(line(p))}</td><td><button class="sec" data-del title="Entfernen" style="padding:3px 8px">✕</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Noch keine Artikel – oben suchen und anklicken.</td></tr>';
    $('#p-body').querySelectorAll('tr[data-i]').forEach(tr => {
      const p = POS[+tr.dataset.i];
      tr.querySelectorAll('input[data-f]').forEach(inp => inp.oninput = () => {
        const f = inp.dataset.f;
        if (f === 'net') { p.price = r4(Math.max(0, num(inp.value)) * VAT); tr.querySelector('[data-f=price]').value = fmt(p.price); }
        else { p[f] = f === 'name' ? inp.value : Math.max(0, num(inp.value)); if (f === 'price') tr.querySelector('[data-f=net]').value = fmt(p.price / VAT); }
        tr.querySelectorAll('[data-f=net],[data-f=price]').forEach(x => x.classList.toggle('bad', !(p.price > 0)));
        inp.classList.toggle('bad', (f === 'qty' && !(p.qty > 0)) || ((f === 'price' || f === 'net') && !(p.price > 0)));
        tr.querySelector('[data-sum]').textContent = eur(line(p)); total();
      });
      tr.querySelector('[data-del]').onclick = () => { POS.splice(+tr.dataset.i, 1); renderPos(); };
      const lb = tr.querySelector('[data-lp]'); if (lb) lb.onclick = () => { const l = HIST[p.vid][0]; p.price = r4(l.net * VAT); if (Math.abs(p.price - l.gross) < 0.02) p.price = Math.round(l.gross * 100) / 100; renderPos(); };
    });
    total();
  }
  // Preise intern mit 4 Nachkommastellen: netto 22,60 → brutto 26,894 (nicht 26,89), sonst Rundungsfehler in der Netto-Summe
  const VAT = 1.19, fmt = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ','), r4 = n => Math.round(n * 10000) / 10000;
  let SHIPX = null; // Versandkosten brutto ungerundet (wenn netto eingegeben)
  const shipGross = () => SHIPX != null && Math.abs(SHIPX - num($('#p-ship').value)) < 0.006 ? SHIPX : num($('#p-ship').value);
  const line = p => p.qty * p.price * (1 - (p.disc || 0) / 100);
  function total() {
    const g = POS.reduce((s, p) => s + line(p), 0) + shipGross(), n = g / VAT;
    $('#p-total').textContent = eur(g); $('#p-totaln').textContent = eur(n); $('#p-totalv').textContent = eur(g - n);
  }
  $('#p-ship').oninput = () => { SHIPX = null; $('#p-shipn').value = fmt(num($('#p-ship').value) / VAT); total(); };
  $('#p-shipn').oninput = () => { SHIPX = r4(num($('#p-shipn').value) * VAT); $('#p-ship').value = fmt(SHIPX); total(); };
  renderPos(); gate();

  /* ---------- Busy ---------- */
  function busy(t1, t2) {
    let ov = $('#kn-busy');
    if (t1 === false) { if (ov) ov.remove(); return; }
    if (!ov) { ov = document.createElement('div'); ov.id = 'kn-busy'; ov.innerHTML = '<div class="bx"><div class="sp"></div><div class="t1"></div><div class="t2"></div></div>'; $('#kn').appendChild(ov); }
    ov.querySelector('.t1').textContent = t1; ov.querySelector('.t2').textContent = t2 || '';
  }

  /* ---------- Erstellen ---------- */
  const msg = (t, cls) => { $('#f-msg').innerHTML = `<span class="${cls || ''}">${t}</span>`; };
  async function createAddress(contactId, a, typeId, email) {
    const em = a.email || email; const body = Object.assign({}, a, { typeId, options: em ? [{ typeId: 5, value: em }] : [] }); delete body.email;
    const r = await api(`/rest/accounts/contacts/${contactId}/addresses?typeId=${typeId}`, { method: 'POST', body: JSON.stringify(body) });
    return r.id || (r.data && r.data.id);
  }
  async function createCustomer(bill, ship) {
    const firma = $('#n-firma').value.trim(), mail = $('#n-mail').value.trim();
    busy('Lege Kunden an …', firma || ($('#n-vn').value + ' ' + $('#n-nn').value));
    let accountId = null;
    if (firma) {
      const acc = await api('/rest/accounts', { method: 'POST', body: JSON.stringify({ companyName: firma, taxIdNumber: $('#n-vat').value.trim(), timeForPaymentAllowedDays: Math.round(num($('#n-ziel').value)), valuta: Math.round(num($('#n-valuta').value)) }) });
      accountId = acc.id;
    }
    const options = [];
    if (mail) options.push({ typeId: 2, subTypeId: 4, value: mail, priority: 0 });
    if ($('#n-tel').value.trim()) options.push({ typeId: 1, subTypeId: 4, value: $('#n-tel').value.trim(), priority: 0 });
    const ziel = Math.round(num($('#n-ziel').value));
    const c = await api('/rest/accounts/contacts', { method: 'POST', body: JSON.stringify({ typeId: 1, classId: Number($('#n-class').value) || 1, firstName: $('#n-vn').value.trim(), lastName: $('#n-nn').value.trim() || firma, gender: $('#n-gender').value || null, lang: 'de', plentyId: PLENTY_ID, referrerId: 0, timeForPaymentAllowedDays: ziel, valuta: Math.round(num($('#n-valuta').value)), options, accounts: accountId ? [{ id: accountId }] : [] }) });
    const contactId = c.id;
    let linkWarn = '';
    if (accountId) {
      // Kontakt mit Firma verknüpfen (PUT /rest/accounts/contacts/{id} mit accounts:[{id}]) und prüfen
      let linked = false;
      const isLinked = async () => { try { return arr(await api(`/rest/accounts/${accountId}/contacts`)).some(x => x.id == contactId); } catch (e) { return false; } };
      linked = await isLinked();
      if (!linked) { try { await api(`/rest/accounts/contacts/${contactId}`, { method: 'PUT', body: JSON.stringify({ accounts: [{ id: accountId }], timeForPaymentAllowedDays: ziel }) }); } catch (e) {} linked = await isLinked(); }
      if (!linked) linkWarn = 'Hinweis: Firma wurde angelegt, aber nicht automatisch mit dem Kontakt verknüpft (in der Adresse steht die Firma trotzdem).';
    }
    busy('Lege Adressen an …');
    const billId = await createAddress(contactId, bill, 1, mail);
    const shipId = ship ? await createAddress(contactId, ship, 2, mail) : await createAddress(contactId, bill, 2, mail);
    return { contactId, name: firma || ($('#n-vn').value + ' ' + $('#n-nn').value).trim(), email: mail, billId, shipId, linkWarn, classId: Number(c.classId) || Number($('#n-class').value) || 1 };
  }
  async function saveExistingAddress(id, a) {
    if (!id) return;
    const body = Object.assign({}, a); delete body.email; if (a.email) body.options = [{ typeId: 5, value: a.email }];
    await api('/rest/accounts/addresses/' + id, { method: 'PUT', body: JSON.stringify(body) });
  }

  $('#f-go').onclick = async () => {
    if (EDIT) return saveEdit();
    if (ORDER) return;
    const isOffer = $('#f-type').value === '7';
    const bill = $('#a-form').style.display === 'none' ? null : readAddr($('#a-bill'));
    let ship = $('#a-same').checked ? null : readAddr($('#a-ship'));
    const shipMail = $('#a-shipmail').value.trim();
    if (!ship && bill && shipMail && shipMail !== bill.email) ship = Object.assign({}, bill, { email: shipMail });
    const errs = [];
    if (MODE === 'find' && !CUST) errs.push('Kein Kunde gewählt.');
    if (MODE === 'new') { if (!$('#n-mail').value.trim()) errs.push('E-Mail fehlt.'); if (!$('#n-firma').value.trim() && !$('#n-nn').value.trim()) errs.push('Firma oder Nachname fehlt.'); if ($('#n-erech').checked && !$('#n-firma').value.trim()) errs.push('E-Rechnung gibt es nur für Firmenkunden – bitte Firma eintragen.'); }
    if (bill) errs.push(...addrErrors(bill, 'Rechnung')); else errs.push('Adresse fehlt.');
    if (ship) errs.push(...addrErrors(ship, 'Lieferung'));
    if (!POS.length) errs.push('Keine Artikel.');
    POS.forEach(p => { if (!(p.qty > 0)) errs.push(p.number + ': Menge fehlt'); if (!(p.price > 0)) errs.push(p.number + ': Preis darf nicht 0 sein'); });
    if (errs.length) return msg('✖ Bitte prüfen:\n• ' + errs.join('\n• '), 'err');
    $('#f-go').disabled = true;
    try {
      let cust = CUST;
      if (MODE === 'new') cust = await createCustomer(bill, ship);
      else {
        const nz = Math.round(num($('#e-ziel').value)), nv = Math.round(num($('#e-valuta').value));
        // Kein Firmen-Datensatz, aber Firma in der Rechnungsadresse → Firma anlegen und verknüpfen (Plenty nimmt Zahlungsziel von der Firma)
        if (!cust.accountId && bill && bill.name1) {
          busy('Lege Firma an …', bill.name1);
          const acc = await api('/rest/accounts', { method: 'POST', body: JSON.stringify({ companyName: bill.name1, timeForPaymentAllowedDays: nz, valuta: nv }) });
          await api('/rest/accounts/contacts/' + cust.contactId, { method: 'PUT', body: JSON.stringify({ accounts: [{ id: acc.id }] }) }).catch(() => {});
          cust.accountId = acc.id; cust.ziel = -1;
        }
        if (!isPre() && (nz !== cust.ziel || nv !== cust.valuta)) {
          busy('Speichere Zahlungsziel …');
          if (cust.accountId) await api('/rest/accounts/' + cust.accountId, { method: 'PUT', body: JSON.stringify({ timeForPaymentAllowedDays: nz, valuta: nv }) });
          await api('/rest/accounts/contacts/' + cust.contactId, { method: 'PUT', body: JSON.stringify({ timeForPaymentAllowedDays: nz, valuta: nv }) }).catch(() => {});
          cust.ziel = nz; cust.valuta = nv;
        }
        // geänderte Adressen des bestehenden Kunden speichern
        busy('Speichere Adressen …');
        const oMail = o => ((o && o.options || []).find(x => x.typeId == 5) || {}).value || '';
        const changed = (a, o) => o && Object.keys(a).some(k => k === 'email' ? (a.email || '') !== oMail(o) : String(a[k] ?? '') !== String(o[k] ?? ''));
        if (changed(bill, cust.bill)) await saveExistingAddress(cust.billId, bill);
        if (ship && $('#a-shipnew').checked && changed(ship, cust.ship)) cust.shipId = await createAddress(cust.contactId, ship, 2, cust.email);
        else if (ship) { if (cust.shipId && cust.shipId !== cust.billId) { if (changed(ship, cust.ship)) await saveExistingAddress(cust.shipId, ship); } else { cust.shipId = await createAddress(cust.contactId, ship, 2, cust.email); } }
        else cust.shipId = cust.billId;
      }
      busy(isOffer ? 'Erstelle Angebot …' : 'Erstelle Auftrag …');
      const shipProfile = $('#f-ship').value;
      const props = [{ typeId: 3, value: String($('#f-pay').value) }, { typeId: 2, value: String(shipProfile) }, { typeId: 6, value: 'de' }, { typeId: 1, value: String(WAREHOUSE) }];
      if ($('#f-ref').value.trim()) props.push({ typeId: 7, value: $('#f-ref').value.trim() });
      const items = POS.map(p => ({ typeId: 1, referrerId: 0, itemVariationId: p.vid, quantity: p.qty, orderItemName: p.name, countryVatId: VAT_COUNTRY, vatField: 0, shippingProfileId: Number(shipProfile), properties: [{ typeId: 1, value: String(WAREHOUSE) }], amounts: [{ isSystemCurrency: true, currency: 'EUR', exchangeRate: 1, priceOriginalGross: r4(p.price), discount: +(p.disc || 0), isPercentage: true }] }));
      items.push({ typeId: 6, referrerId: 0, itemVariationId: 0, quantity: 1, orderItemName: 'Versandkosten', countryVatId: VAT_COUNTRY, vatField: 0, amounts: [{ isSystemCurrency: true, currency: 'EUR', exchangeRate: 1, priceOriginalGross: r4(shipGross()) }] });
      const order = await api('/rest/orders', { method: 'POST', body: JSON.stringify({
        typeId: Number($('#f-type').value), plentyId: PLENTY_ID, referrerId: 0, statusId: Number($('#f-status').value),
        properties: props,
        addressRelations: [{ typeId: 1, addressId: cust.billId }, { typeId: 2, addressId: cust.shipId || cust.billId }],
        relations: [{ referenceType: 'contact', referenceId: cust.contactId, relation: 'receiver' }],
        ...(OFFER_SRC && !isOffer ? { orderReferences: [{ referenceOrderId: OFFER_SRC, referenceType: 'parent' }] } : {}),
        orderItems: items,
      }) });
      if (OFFER_SRC && !isOffer) { OFFERS = OFFERS.filter(x => x.id !== OFFER_SRC); OFFER_SRC = null; offerBanner(); }
      // Zahlungsziel direkt am Auftrag (für Dokumente/E-Mail)
      const pz = MODE === 'new' ? Math.round(num($('#n-ziel').value)) : cust.ziel, pvd = MODE === 'new' ? Math.round(num($('#n-valuta').value)) : cust.valuta;
      if (!isPre() && (pz > 0 || pvd > 0)) { try { await api('/rest/orders/' + order.id, { method: 'PUT', body: JSON.stringify({ paymentTerms: { paymentAllowedDays: pz || 0, valutaDays: pvd || 0, earlyPaymentDiscount: 0, earlyPaymentDiscountDays: 0 } }) }); } catch (e) {} }
      if ($('#f-note').value.trim()) { try { const me = await api('/rest/users/me'); await api('/rest/comments', { method: 'POST', body: JSON.stringify({ referenceType: 'order', referenceValue: order.id, text: $('#f-note').value.trim(), isVisibleForContact: false, userId: me.id }) }); } catch (e) {} }
      busy(false);
      const docText = $('#f-doctext').value.trim();
      if (docText) await saveDocText(order.id, docText);
      ORDER = { id: order.id, isOffer, cust, note: $('#f-note').value.trim(), docText, status: $('#f-status').value, pre: isPre() };
      await mapItems();
      done(order, cust, isOffer);
    } catch (e) { busy(false); msg('✖ ' + e.message, 'err'); }
    $('#f-go').disabled = false;
  };

  /* ---------- Ergebnis: PDF + E-Mail ---------- */
  async function findDoc(id, type) { const j = await api('/rest/orders/documents/find?orderId=' + id + '&type=' + type); return (j.entries || []).filter(d => d.type === type).sort((a, b) => b.id - a.id)[0]; }
  // Freitext für Dokumente: als Auftrags-Kommentar „Dokumenttext: …“ gespeichert, damit auch Lieferschein/Rechnung
  // (Reiter Aufträge, R/L) ihn später mitgeben; beim Erzeugen als Dokument-Kommentar übergeben.
  const DOCTAG = 'Dokumenttext: ';
  async function saveDocText(id, text) {
    try { const me = await api('/rest/users/me'); await api('/rest/comments', { method: 'POST', body: JSON.stringify({ referenceType: 'order', referenceValue: id, text: DOCTAG + text, isVisibleForContact: false, userId: me.id }) }); } catch (e) {}
  }
  const docBody = id => JSON.stringify(ORDER && ORDER.id === id && ORDER.docText ? { comment: ORDER.docText } : {});
  async function ensureDoc(id, type) {
    let d = await findDoc(id, type);
    const stale = ORDER && ORDER.id === id && ORDER.stale && ORDER.stale[type];
    if (!d || stale) {
      const prev = d ? d.id : 0;
      if (d && stale) { try { await api(`/rest/orders/${id}/documents/${d.id}/archive`, { method: 'POST', body: '{}' }); } catch (e) {} }
      d = null;
      await api(`/rest/orders/${id}/documents/${type}/generate`, { method: 'POST', body: docBody(id) });
      if (stale) delete ORDER.stale[type];
      for (let i = 0; i < 30 && !(d && d.id > prev && d.status === 'done'); i++) { await new Promise(r => setTimeout(r, 1000)); d = await findDoc(id, type); }
      if (d && d.id <= prev) d = null;
    }
    for (let i = 0; i < 30 && !(d && d.status === 'done'); i++) { await new Promise(r => setTimeout(r, 1000)); d = await findDoc(id, type); }
    if (!d || d.status !== 'done') throw new Error('Dokument wurde nicht fertig erstellt');
    return d;
  }
  // altes Dokument archivieren und neu erstellen (wie in der Plenty-Auftragsmaske)
  async function regenDoc(id, type) {
    if (ORDER && ORDER.id === id) { ORDER.stale = ORDER.stale || {}; ORDER.stale[type] = true; }
    return ensureDoc(id, type);
  }
  const isXmlDoc = d => /\.xml$/i.test((d && d.path) || '');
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
  async function showPdf(d, title, regen, xmlD) {
    const xml = isXmlDoc(d);
    const r = await fetch('/rest/documents/' + d.id, { headers: { Authorization: 'Bearer ' + TOKEN } });
    if (!r.ok) throw new Error('Download ' + r.status);
    const buf = await r.arrayBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: xml ? 'text/xml' : 'application/pdf' }));
    let xurl = '';
    if (xmlD && xmlD.id !== d.id) { const xr = await fetch('/rest/documents/' + xmlD.id, { headers: { Authorization: 'Bearer ' + TOKEN } }); if (xr.ok) xurl = URL.createObjectURL(new Blob([await xr.arrayBuffer()], { type: 'application/xml' })); }
    if (!xml && !xurl && d.type === 'invoice') { const e = await pdfXml(buf); if (e) xurl = URL.createObjectURL(new Blob([e], { type: 'application/xml' })); }
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box"><div class="ph"><h3 style="margin:0">${esc(title)}</h3><span class="muted">${esc(d.numberWithPrefix || '')}${xml ? ' · E-Rechnung (nur XML)' : xurl ? ' · E-Rechnung ZUGFeRD (PDF + XML)' : ''}</span><span style="margin-left:auto;display:flex;gap:8px">${regen ? '<button class="warn" data-r title="Aktuelles PDF archivieren und mit den aktuellen Auftragsdaten neu erstellen">🗂 Archivieren &amp; neu erstellen</button>' : ''}${xml ? '' : '<button data-p>🖨 Drucken</button>'}<a class="btnl" href="${url}" download="${esc(title)}.${xml ? 'xml' : 'pdf'}" style="padding:7px 13px;border-radius:5px;background:#45606d;color:#fff;text-decoration:none">⬇ ${xml ? 'XML' : 'PDF'}</a>${xurl ? `<a class="btnl" href="${xurl}" download="${esc(title)}.xml" style="padding:7px 13px;border-radius:5px;background:#5b3fa8;color:#fff;text-decoration:none">⬇ XML (E-Rechnung)</a>` : ''}<button class="sec" data-x>✕ Schließen</button></span></div><iframe src="${url}"></iframe></div>`;
    $('#kn').appendChild(m);
    m.querySelector('[data-x]').onclick = () => m.remove();
    m.onclick = e => { if (e.target === m) m.remove(); };
    if (d.type === 'invoice' && ORDER) addSendBtn(m.querySelector('[data-x]').parentNode, ORDER.id, (t, bad) => { const e = m.querySelector('.muted'); e.textContent = t; e.style.color = bad ? '#c00000' : '#1f7a4d'; });
    if (regen) m.querySelector('[data-r]').onclick = async () => {
      if (!confirm('Aktuelles PDF ' + (d.numberWithPrefix || '') + ' archivieren und neu erstellen?')) return;
      m.remove(); URL.revokeObjectURL(url);
      try { busy('PDF wird archiviert und neu erstellt …'); const nd = await regen(); busy(false); await showPdf(nd, title, regen); }
      catch (e) { busy(false); alert('Fehler: ' + e.message); }
    };
    if (m.querySelector('[data-p]')) m.querySelector('[data-p]').onclick = () => { try { m.querySelector('iframe').contentWindow.print(); } catch (e) { window.open(url, '_blank'); } };
  }
  /* ---------- Bearbeiten nach dem Erstellen ---------- */
  async function mapItems() {
    const o = await api('/rest/orders/' + ORDER.id + '?with[]=orderItems.amounts&with[]=amounts');
    ORDER.isNet = !!((o.amounts || [])[0] || {}).isNet;
    const its = (o.orderItems || []).filter(i => i.typeId === 1);
    ORDER.itemIds = its.map(i => i.id);
    const used = new Set();
    POS.forEach(p => { const it = its.find(i => !used.has(i.id) && i.itemVariationId === p.vid); if (it) { used.add(it.id); p.oid = it.id; p.aid = (it.amounts[0] || {}).id; } });
    const sh = (o.orderItems || []).find(i => i.typeId === 6);
    ORDER.ship = sh ? { id: sh.id, aid: (sh.amounts[0] || {}).id } : null;
  }
  async function saveEdit() {
    const bill = readAddr($('#a-bill'));
    let ship = $('#a-same').checked ? null : readAddr($('#a-ship'));
    const shipMail = $('#a-shipmail').value.trim();
    if (!ship && bill && shipMail && shipMail !== bill.email) ship = Object.assign({}, bill, { email: shipMail });
    const errs = [...addrErrors(bill, 'Rechnung')];
    if (ship) errs.push(...addrErrors(ship, 'Lieferung'));
    if (!POS.length) errs.push('Keine Artikel.');
    POS.forEach(p => { if (!(p.qty > 0)) errs.push(p.number + ': Menge fehlt'); if (!(p.price > 0)) errs.push(p.number + ': Preis darf nicht 0 sein'); });
    if (errs.length) return msg('✖ Bitte prüfen:\n• ' + errs.join('\n• '), 'err');
    const cust = ORDER.cust;
    $('#f-go').disabled = true;
    try {
      busy('Speichere Adressen …');
      await saveExistingAddress(cust.billId, bill);
      if (ship) { if (cust.shipId && cust.shipId !== cust.billId) await saveExistingAddress(cust.shipId, ship); else cust.shipId = await createAddress(cust.contactId, ship, 2, cust.email); }
      else cust.shipId = cust.billId;
      busy('Speichere ' + (ORDER.isOffer ? 'Angebot' : 'Auftrag') + ' ' + ORDER.id + ' …');
      const shipProfile = $('#f-ship').value;
      const props = [{ typeId: 3, value: String($('#f-pay').value) }, { typeId: 2, value: String(shipProfile) }];
      if ($('#f-ref').value.trim()) props.push({ typeId: 7, value: $('#f-ref').value.trim() });
      const amt = p => ({ priceOriginalGross: r4(p.price), discount: +(p.disc || 0), isPercentage: true });
      const items = POS.map(p => p.oid
        ? { id: p.oid, quantity: p.qty, orderItemName: p.name, amounts: [Object.assign({ id: p.aid }, amt(p))] }
        : { typeId: 1, referrerId: 0, itemVariationId: p.vid, quantity: p.qty, orderItemName: p.name, countryVatId: VAT_COUNTRY, vatField: 0, shippingProfileId: Number(shipProfile), properties: [{ typeId: 1, value: String(WAREHOUSE) }], amounts: [Object.assign({ isSystemCurrency: true, currency: 'EUR', exchangeRate: 1 }, amt(p))] });
      const sc = r4(shipGross());
      if (ORDER.ship) items.push({ id: ORDER.ship.id, quantity: 1, amounts: [{ id: ORDER.ship.aid, priceOriginalGross: sc }] });
      else items.push({ typeId: 6, referrerId: 0, itemVariationId: 0, quantity: 1, orderItemName: 'Versandkosten', countryVatId: VAT_COUNTRY, vatField: 0, amounts: [{ isSystemCurrency: true, currency: 'EUR', exchangeRate: 1, priceOriginalGross: sc }] });
      await api('/rest/orders/' + ORDER.id, { method: 'PUT', body: JSON.stringify({ statusId: Number($('#f-status').value), properties: props, addressRelations: [{ typeId: 1, addressId: cust.billId }, { typeId: 2, addressId: cust.shipId || cust.billId }], orderItems: items }) });
      ORDER.status = $('#f-status').value; ORDER.pre = isPre();
      const keep = new Set(POS.map(p => p.oid).filter(Boolean));
      for (const id of ORDER.itemIds || []) if (!keep.has(id)) await api(`/rest/orders/${ORDER.id}/items/${id}`, { method: 'DELETE' });
      const dt = $('#f-doctext').value.trim();
      if (dt !== (ORDER.docText || '')) { await saveDocText(ORDER.id, dt || '(leer)'); ORDER.docText = dt; }
      const note = $('#f-note').value.trim();
      if (note && note !== ORDER.note) { try { const me = await api('/rest/users/me'); await api('/rest/comments', { method: 'POST', body: JSON.stringify({ referenceType: 'order', referenceValue: ORDER.id, text: note, isVisibleForContact: false, userId: me.id }) }); ORDER.note = note; } catch (e) {} }
      await mapItems();
      ORDER.stale = { offer: true, order_confirmation: true, invoice: true };
      busy(false); EDIT = false; msg('');
      done({ id: ORDER.id }, cust, ORDER.isOffer, '✔ Änderungen gespeichert – PDF wird beim nächsten Anzeigen/Senden neu erstellt.');
    } catch (e) { busy(false); msg('✖ ' + esc(e.message), 'err'); }
    $('#f-go').disabled = false;
  }

  function done(order, cust, isOffer, info) {
    applyState();
    const dtype = isOffer ? 'offer' : 'order_confirmation';
    const dname = isOffer ? 'Angebot' : 'Auftragsbestätigung';
    const box = $('#c-done'); box.style.display = '';
    box.innerHTML = `<h2>✔ ${isOffer ? 'Angebot' : 'Auftrag'} <a href="/plenty/terra/order/order-ui/${order.id}" target="_blank" rel="noopener">${order.id}</a> erstellt</h2>
      ${$('#f-ref').value.trim() ? `<div>Externe Bestell-ID: <b>${esc($('#f-ref').value.trim())}</b></div>` : ''}
      ${ORDER.pre ? '<div>Zahlungsart: <b>Vorkasse</b></div>' : `<div>Zahlungsziel: <b>${cust.ziel != null ? cust.ziel : Math.round(num($('#n-ziel').value))} Tage</b> · Valuta <b>${cust.valuta != null ? cust.valuta : Math.round(num($('#n-valuta').value))} Tage</b></div>`}
      <div>Kunde: <b>${esc(cust.name)}</b> (Kunde ${cust.contactId})${cust.email ? ' · ' + esc(cust.email) : ''}</div>
      ${cust.linkWarn ? `<div class="err" style="margin-top:6px">${esc(cust.linkWarn)}</div>` : ''}
      ${isOffer || !ZUG ? '' : isZug(cust.classId) ? `<div>Rechnung: <b style="color:#5b3fa8">📄 E-Rechnung (ZUGFeRD) – PDF mit eingebetteter XML</b></div>${ORDER.isNet ? '<div class="err">⚠ Netto-Auftrag (steuerfrei): Für Netto ist noch keine E-Rechnungs-Vorlage eingerichtet – Plenty erstellt eine normale PDF-Rechnung.</div>' : ''}` : '<div>Rechnung: normale PDF</div>'}
      <div class="actions">
        <button id="d-pdf">📄 ${dname} anzeigen</button>
        ${isOffer ? '' : '<button class="sec" id="d-inv">🧾 Rechnung anzeigen</button>'}
        <button class="sec" id="d-edit">✎ Bearbeiten</button>
        <a class="btnl" href="/plenty/terra/order/order-ui/${order.id}" target="_blank" rel="noopener" style="padding:7px 13px;border-radius:5px;background:#173f52;color:#fff;text-decoration:none;font-weight:600">↗ ${isOffer ? 'Angebot' : 'Auftrag'} ${order.id} in Plenty öffnen</a>
        <button class="sec" id="d-new">＋ Neuer Vorgang</button>
      </div>
      ${isOffer ? '' : `<div class="sendrow" style="background:#e9f5ec;border-color:#8cc49b"><label style="margin:0;font-weight:700;color:#1d2a33">Status:</label><b id="d-stname"></b>${ORDER.pre ? '<span class="muted">(Vorkasse – bleibt bis Zahlungseingang auf Warten auf Zahlung)</span>' : '<select id="d-st" style="width:auto;min-width:260px"></select><button id="d-stset">Status setzen</button><button class="ok" id="d-ship" style="font-weight:700">🚚 Freigabe Versand</button>'}</div>`}
      <div class="sendrow"><label for="d-to" style="margin:0;font-weight:700;color:#1d2a33">✉ ${dname} per E-Mail senden an:</label><input id="d-to" type="text" placeholder="E-Mail-Adresse(n), mehrere mit Komma"><button class="warn" id="d-mail">Senden</button></div>
      <div class="msg" id="d-msg">${info ? '<span class="good">' + esc(info) + '</span>' : ''}</div>`;
    box.scrollIntoView({ behavior: 'smooth' });
    const dm = (t, c) => box.querySelector('#d-msg').innerHTML = `<span class="${c || ''}">${t}</span>`;
    box.querySelector('#d-pdf').onclick = async () => { try { busy(dname + ' wird erstellt …'); const d = await ensureDoc(order.id, dtype); busy(false); await showPdf(d, dname + ' ' + order.id, () => regenDoc(order.id, dtype)); } catch (e) { busy(false); dm('✖ ' + esc(e.message), 'err'); } };
    if (box.querySelector('#d-inv')) box.querySelector('#d-inv').onclick = async () => {
      try {
        busy('Rechnung wird erstellt …'); const d = await ensureDoc(order.id, 'invoice');
        // E-Rechnung: zur gleichen Rechnungsnummer PDF + XML – PDF zeigen, XML als Download dazu
        let sib = [d];
        for (let i = 0; i < 6 && d.numberWithPrefix; i++) {
          const j = await api('/rest/orders/documents/find?orderId=' + order.id + '&type=invoice');
          sib = (j.entries || []).filter(x => x.type === 'invoice' && x.status === 'done' && x.numberWithPrefix === d.numberWithPrefix);
          if (sib.some(x => !isXmlDoc(x)) || !sib.some(isXmlDoc)) break;
          await new Promise(r => setTimeout(r, 1000));
        }
        if (!sib.length) sib = [d];
        busy(false);
        await showPdf(sib.find(x => !isXmlDoc(x)) || d, 'Rechnung ' + order.id, null, sib.find(isXmlDoc));
      } catch (e) { busy(false); dm('✖ ' + esc(e.message), 'err'); }
    };
    if (!isOffer) {
      const stName = id => { const x = STATUSES.find(y => String(y.id) === String(id)); return id + ' | ' + String(x ? x.name : '').replace(/^\s*[\d.]+\s*\|\s*/, ''); };
      const cur = String(ORDER.status || $('#f-status').value);
      const showCur = st => { const e = box.querySelector('#d-stname'); e.textContent = 'aktuell ' + stName(st); e.classList.toggle('st5t', String(st) === '5'); };
      showCur(cur);
      if (!ORDER.pre) {
      const dst = box.querySelector('#d-st');
      dst.innerHTML = ['4', '5'].map(i => `<option value="${i}"${i === '5' ? ' class="st5"' : ''}${i === cur ? ' selected' : ''}>${esc(stName(i))}</option>`).join('');
      const setSt = async st => {
        try {
          busy('Setze Status …', stName(st));
          await api('/rest/orders/' + order.id, { method: 'PUT', body: JSON.stringify({ statusId: Number(st) }) });
          busy(false); ORDER.status = st; $('#f-status').value = st; markSt($('#f-status'));
          showCur(st); box.querySelector('#d-st').value = st; markSt(box.querySelector('#d-st'));
          dm('✔ Auftrag ' + order.id + ' steht jetzt auf ' + esc(stName(st)), 'good');
        } catch (e) { busy(false); dm('✖ ' + esc(e.message), 'err'); }
      };
      markSt(dst); dst.onchange = () => markSt(dst);
      box.querySelector('#d-stset').onclick = () => setSt(box.querySelector('#d-st').value);
      box.querySelector('#d-ship').onclick = () => { if (confirm('Auftrag ' + order.id + ' auf „5 | Freigabe Versand“ setzen? Er wird dann versendet.')) setSt('5'); };
      }
    }
    const toInp = box.querySelector('#d-to');
    toInp.value = cust.email || '';
    api(`/rest/mail_templates/email_service/loadPreview/${TPL[dtype]}?accountType=webstore&loadAttachments=false&contacts=&orders=${order.id}&emails=&lang=de&receiver=0`)
      .then(pv => { const t = (pv.to || []).map(x => x.email || x.address).filter(Boolean).join(', '); if (t && !toInp.dataset.touched) toInp.value = t; }).catch(() => {});
    toInp.oninput = () => { toInp.dataset.touched = '1'; toInp.classList.remove('bad'); };
    box.querySelector('#d-edit').onclick = () => { EDIT = true; applyState(); box.style.display = 'none'; msg('✎ Bearbeitungsmodus – Änderungen vornehmen und unten „Änderungen speichern“ klicken.', 'good'); $('#c-pos').scrollIntoView({ behavior: 'smooth' }); };
    box.querySelector('#d-mail').onclick = async () => {
      const list = toInp.value.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
      if (!list.length || list.some(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) { toInp.classList.add('bad'); return dm('✖ Bitte gültige E-Mail-Adresse eintragen.', 'err'); }
      const to = list.join(', ');
      try {
        busy(dname + ' wird erstellt …'); await ensureDoc(order.id, dtype);
        busy('E-Mail wird vorbereitet …', to);
        const pv = await api(`/rest/mail_templates/email_service/loadPreview/${TPL[dtype]}?accountType=webstore&loadAttachments=true&contacts=&orders=${order.id}&emails=&lang=de&receiver=0`);
        const accs = arr(await api('/rest/mail_templates/email_service/accounts?accountType=webstore'));
        const account = accs.find(x => x.id === pv.clientId) || accs[0];
        if (!account) throw new Error('Kein E-Mail-Konto gefunden');
        if (!(pv.attachments || []).length) throw new Error('PDF-Anhang fehlt');
        const old = pv.to || [];
        const rcpt = list.map(e => { const o = old.find(x => (x.email || x.address || '').toLowerCase() === e.toLowerCase()); return { email: e, address: e, name: o ? o.name || '' : '' }; });
        busy('E-Mail wird gesendet …', to);
        const r = await api('/rest/mail_templates/email_service/sendPreview', { method: 'POST', body: JSON.stringify({ account, to: rcpt, cc: pv.cc || [], bcc: pv.bcc || [], replyTo: pv.replyTo || [], subject: pv.subject, body: pv.body, attachments: pv.attachments, orders: [order.id], templateId: TPL[dtype] }) });
        busy(false);
        if (r && (r.success === 1 || r.success === true)) dm('✔ E-Mail mit PDF gesendet an ' + esc(to), 'good');
        else dm('✖ ' + esc((r && r.message) || 'E-Mail konnte nicht gesendet werden'), 'err');
      } catch (e) { busy(false); dm('✖ ' + esc(e.message), 'err'); }
    };
    box.querySelector('#d-new').onclick = () => reset();
  }
  /* ---------- Auftrag aus PDF einlesen (Bestellung des Kunden) ----------
     Liest den Text der PDF (pdf.js, lokal im Plugin), sucht Kunde (E-Mail / USt-ID / Firma), Lieferadresse,
     Bestellnummer und Artikel (Artikelnummer, EAN oder Name) und füllt die Maske. Nichts wird gespeichert –
     erst „Auftrag erstellen“ legt an. Gescannte PDFs (nur Bild, z. B. unterschrieben und eingescannt) werden per Texterkennung
     (Tesseract, lokal im Plugin unter ui/ocr/) gelesen – nichts verlässt den Browser. */
  let PDFJS = null, CATALOG = null;
  const loadPdfJs = async () => {
    if (PDFJS) return PDFJS;
    PDFJS = await import(new URL('pdfjs.min.js', location.href).href);
    PDFJS.GlobalWorkerOptions.workerSrc = new URL('pdfjs.worker.min.js', location.href).href;
    return PDFJS;
  };
  // Texterkennung für eingescannte Seiten: Tesseract (WebAssembly) + deutsche Sprachdaten aus ui/ocr/
  let OCR = null;
  const loadOcr = async () => {
    if (OCR) return OCR;
    const base = new URL('ocr/', location.href).href;
    if (!window.TesseractCore) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = base + 'tesseract-core-simd-lstm.js'; sc.onload = ok; sc.onerror = () => no(new Error('Texterkennung ist im Plugin noch nicht installiert (ui/ocr fehlt)')); document.head.appendChild(sc); });
    const M = await window.TesseractCore({ locateFile: f => base + f });
    const td = await fetch(base + 'deu.traineddata').then(r => { if (!r.ok) throw new Error('Sprachdaten für die Texterkennung fehlen'); return r.arrayBuffer(); });
    M.FS.writeFile('deu.traineddata', new Uint8Array(td));
    const api = new M.TessBaseAPI();
    if (api.Init(null, 'deu')) throw new Error('Texterkennung konnte nicht gestartet werden');
    OCR = { M, api }; return OCR;
  };
  const OCR_DPI = 300;
  async function ocrPage(page) { // → TSV von Tesseract (Wörter mit Position in Pixeln bei 300 dpi)
    const { M, api } = await loadOcr();
    const vp = page.getViewport({ scale: OCR_DPI / 72 });
    const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const png = new Uint8Array(await (await new Promise(ok => cv.toBlob(ok, 'image/png'))).arrayBuffer());
    M.FS.writeFile('/input', png); api.SetImageFile();
    const tsv = api.GetTSVText(0); api.Clear();
    return tsv;
  }
  async function pdfLines(buf, onOcr) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: buf }).promise;
    const out = [];
    out.ocr = 0;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], w: i.width || 0, t: i.str }));
      if (its.length >= 5) { rowsFrom(its, p, 3, out); continue; }
      // kein Text auf der Seite → eingescannt → Texterkennung (nur die ersten 3 Seiten, danach kommen meist AGB)
      if (p > 3) continue;
      if (onOcr) onOcr(p, doc.numPages);
      rowsFrom(ocrItems(await ocrPage(page), OCR_DPI / 72), p, 5, out); out.ocr++;
    }
    return out;
  }
  function ocrItems(tsv, scale) { // Tesseract-TSV → Wörter in pt (y nach oben wie bei pdf.js)
    const its = [];
    String(tsv).split('\n').forEach(l => {
      const c = l.split('\t'); if (c[0] !== '5' || c.length < 12) return;
      const t = c.slice(11).join(' ').replace(/^[’‘'`´"„“]+|[’‘'`´"“]+$/g, '').trim();
      if (!t || +c[10] < 25 && !/\d/.test(t)) return;
      const L = +c[6], T = +c[7], W = +c[8], Hh = +c[9];
      its.push({ x: L / scale, y: -(T + Hh / 2) / scale, w: W / scale, t });
    });
    return its;
  }
  function rowsFrom(its, p, tol, out) { // Wörter → Zeilen, Zeilen → Spalten (Lücke > 14 pt = neue Spalte)
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    its.forEach(i => { const r = rows.find(r => Math.abs(r.y - i.y) < tol); r ? r.it.push(i) : rows.push({ y: i.y, it: [i] }); });
    rows.sort((a, b) => b.y - a.y).forEach(r => {
      r.it.sort((a, b) => a.x - b.x);
      const segs = [];
      r.it.forEach(i => { const s = segs[segs.length - 1]; if (s && i.x - s.end < 14) { s.t += (i.x - s.end > 1.5 ? ' ' : '') + i.t; s.end = i.x + i.w; } else segs.push({ x: i.x, end: i.x + i.w, t: i.t }); });
      segs.forEach(s => s.t = s.t.replace(/\s+/g, ' ').trim());
      const sg = segs.filter(s => s.t);
      if (sg.length) out.push({ page: p, segs: sg, txt: sg.map(s => s.t).join('   ') });
    });
  }
  async function loadCatalog() {
    if (CATALOG) return CATALOG;
    const pg = async url => { const f = await api(url + '&itemsPerPage=250&page=1'); const out = [f]; for (let p = 2; p <= (f.lastPageNumber || 1); p++) out.push(await api(url + '&itemsPerPage=250&page=' + p)); return out.flatMap(j => j.entries || []); };
    const [vars, items] = await Promise.all([pg('/rest/items/variations?isActive=true&with=variationBarcodes,variationSalesPrices'), pg('/rest/items?lang=de')]);
    const I = {}; items.forEach(i => { const t = (i.texts || []).find(x => x.lang === 'de') || (i.texts || [])[0]; I[i.id] = t ? t.name1 : ''; });
    const byNr = {}, byEan = {};
    vars.forEach(v => { v._name = (v.name || I[v.itemId] || v.number || '').trim(); if (v.number) byNr[String(v.number).toLowerCase()] = v; (v.variationBarcodes || []).forEach(b => { if (b.code) byEan[String(b.code)] = v; }); });
    CATALOG = { vars, byNr, byEan };
    return CATALOG;
  }
  const deNum = s => { s = String(s).trim(); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ''); return parseFloat(s.replace(',', '.')); };
  const OWN = /keycoon|firemat\.de|noosy|vilbeler|60388|DE ?254 ?290 ?293/i;
  const NOISE = /^(summe|gesamt|zwischensumme|netto|brutto|mwst|ust|umsatzsteuer|versand|porto|fracht|lieferkosten|rabatt|skonto|seite|page|iban|bic|bank|tel|fax|e-?mail|www|ust-?id|steuer|amtsgericht|hrb|geschäftsführ)/i;
  const PLZ_RE = /^(?:(D|DE|A|AT)-?\s?)?(\d{4,5})\s+(\S.*)$/i;
  function parseAddrBlock(L) {
    L = L.map(s => String(s || '').replace(/^[<>\s]+|[<>\s]+$/g, '').trim()).filter(s => s && !OWN.test(s) && !/^(deutschland|germany)$/i.test(s));
    const pi = L.findIndex(s => /^(?:D-?\s?|DE-?\s?)?(?!00)\d{5}\s+[A-ZÄÖÜa-zäöü]/.test(s) || /^(?:A-?\s?|AT-?\s?)\d{4}\s+[A-ZÄÖÜ]/.test(s));
    if (pi < 1) return null;
    const pm = L[pi].match(PLZ_RE);
    const a = { postalCode: pm[2], town: pm[3].replace(/\s+(Deutschland|Germany|Österreich|Austria)$/i, '').trim(), countryId: 1 };
    const iso = /^(A|AT)$/i.test(pm[1] || '') || pm[2].length === 4 || /österreich|austria/i.test(L.slice(pi, pi + 2).join(' ')) ? 'AT' : 'DE';
    const cid = Object.keys(CTRY).find(id => CTRY[id] === iso); if (cid) a.countryId = Number(cid);
    const si = pi - 1; L[si] = L[si].replace(/([a-zäöüß.])(\d+\s?[a-zA-Z]?)$/, '$1 $2'); const sm = L[si].match(/^(.*?[^\d\s].*?)\s+(\d+\s?[a-zA-Z]?(?:\s?[-\/]\s?\d+\s?[a-zA-Z]?)?)$/);
    if (sm && !/postfach/i.test(L[si])) { a.address1 = sm[1].replace(/,$/, ''); a.address2 = sm[2].replace(/\s/g, ''); } else { a.address1 = L[si]; a.address2 = ''; }
    const names = L.slice(Math.max(0, si - 4), si).filter(n => !/^\(?(bitte|liefer|rechnungs|ansprech|tel|fax|e-?mail)|^firma:?$|^\(.*\)$/i.test(n)).reduce((acc, n) => { if (acc.length && /^(gmbh|ag\b|kg\b|&\s?co|co\.?\s?kg|mbh|e\.\s?v\.|ug\b|ohg|se\b)/i.test(n)) acc[acc.length - 1] += ' ' + n; else acc.push(n); return acc; }, []);
    // 1. Zeile = Firma/Einrichtung, „Herr/Frau/z.Hd.“ = Person, Rest (Abteilung, Warenannahme, Zeiten) = Adresszusatz
    let pIdx = names.findIndex(n => /^(herrn?|frau|z\.?\s?hd|attn|ansprechpartner|wempf)/i.test(n));
    const nv = pIdx < 0 ? names.findIndex((n, k) => k > 0 && /^[A-ZÄÖÜ][a-zäöüß\-]+,\s*[A-ZÄÖÜ][a-zäöüß\-]+$/.test(n)) : -1; // „Weimann, Daniela“
    if (nv > 0) { const [nn, vn] = names[nv].split(/,\s*/); names[nv] = vn + ' ' + nn; pIdx = nv; }
    a.name1 = names[0] && names[0] !== names[pIdx] ? names[0] : '';
    if (pIdx >= 0) { let pn = names[pIdx]; for (let k = 0; k < 4; k++) pn = pn.replace(/^(z\.?\s?hd\.?\s*(von)?|attn\.?:?|ansprechpartner(in)?:?|wempf\.?:?|herrn?|frau|dr\.?)\s*/i, ''); const pp = pn.trim().split(/\s+/); a.name3 = pp.pop() || ''; a.name2 = pp.join(' '); }
    const other = names.filter((n, i) => i !== pIdx && n !== a.name1);
    if (other.length) a.address3 = other.join(' · ').slice(0, 50);
    if (!a.name1 && a.address3) { a.name1 = a.address3; delete a.address3; }
    return a;
  }
  const ADR_KW = /(liefer(an)?schrift|lieferadresse|leistungsadresse|lieferort|versandadresse|anliefer(ung|adresse)|warenempfänger|lieferung an|liefern sie an|ship to|delivery address)/i;
  const BILL_KW = /(rechnungs(an)?schrift|rechnungsadresse|rechnung\s+an\b|bill to|invoice address)/i;
  function blockAt(lines, i, x0, kw) { // Zeilen unter einem Stichwort in derselben Spalte (oder alles in einer Zeile mit Kommas)
    const first = lines[i].segs.find(s => Math.abs(s.x - x0) < 4);
    const after = first ? first.t.replace(new RegExp('^.*?' + kw.source + '\\s*:?\\s*', 'i'), '').trim() : '';
    if (after && after.split(/,\s*/).length >= 3 && /\b\d{4,5}\s+\S/.test(after)) return after.replace(/[<>]+/g, '').split(/,\s*/);
    const out = after ? [after] : [];
    if (!after) { const right = lines[i].segs.find(s => s.x > x0 + 15 && s.x < x0 + 160 && !kw.test(s.t) && !/:\s|\d{1,2}\.\d{1,2}\.\d{2,4}/.test(s.t)); if (right) { out.push(right.t); x0 = right.x; } }
    for (let k = i + 1; k < Math.min(lines.length, i + 12); k++) {
      const s = lines[k].segs.filter(s => s.x >= x0 - 25 && s.x <= x0 + 200).map(s => s.t).join(' ').trim();
      if (!s) continue; // Zeile gehört zur anderen Spalte (z. B. unsere Anschrift links daneben)
      const parts = s.split(/,\s*/);
      if (parts.length >= 3 && parts.some(x => /^(?:D-?\s?)?\d{5}\s+\S/.test(x))) { out.push(...parts); break; }
      out.push(s);
      if (/^(?:D-?\s?|DE-?\s?|A-?\s?|AT-?\s?)?\d{4,5}\s+\S/.test(s)) break;
    }
    return out;
  }
  function parseOrderPdf(lines, cat) {
    const all = lines.map(l => l.txt), text = all.join('\n');
    const r = { emails: [], vat: '', ref: '', offer: null, custNo: null, net: true, ship: null, bill: null, items: [], unmatched: [], firmHints: [] };
    r.emails = [...new Set((text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).map(s => s.toLowerCase().replace(/\.$/, '')))].filter(e => !OWN.test(e) && !/^(rechnung|xrechnung|invoice|buchhaltung|info|noreply|no-reply)/i.test(e));
    const vk = text.match(/(ust[-.\s]?id[\w.\-]*|ustidentnummer|umsatzsteuer[-\s]?id[\w\-]*|vat[\s\-]?(no|id|number)?)\.?:?\s*\n?\s*((DE|AT|FR|NL|BE|IT|ES|PL|LU|DK|CZ)\s?\d(?:\s?\d){7,11})/i);
    r.vat = vk ? vk[3].replace(/\s/g, '') : ((text.match(/\bDE\d{9}\b/g) || []).find(v => !OWN.test(v)) || '');
    if (OWN.test(r.vat)) r.vat = '';
    // Bestellnummer: hinter dem Stichwort oder in der Zeile darunter (muss Ziffern enthalten)
    const REFKW = /(bestell(?:ung)?(?:s)?[-\s]?(?:nr\.?|nummer|no\.?)|bestellnummer|bestellung(?:\s+nr\.?)?|auftrags?[-\s]?(?:nr\.?|nummer)|po[-\s]?(?:nr\.?|number|no\.?)|order\s?(?:no\.?|number))(?:\s*\/\s*datum)?/i;
    const goodRef = s => !!s && (s.match(/\d/g) || []).length >= 4 && !/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(s);
    const REFTOK = /^([A-Z0-9][A-Z0-9\-\/.]{3,})/i;
    // ganze Zelle, wenn sie nur aus einer Nummer besteht (auch „FB G -66373- SK“), sonst erstes Wort
    const tok = t => { t = String(t || '').trim(); const nd = t.match(/^([A-Z0-9][A-Z0-9\-.]{3,})\s*\/\s*(\d{1,2}\.\d{1,2}\.\d{2,4})$/i); if (nd && goodRef(nd[1])) return nd[1] + ' / ' + nd[2]; if (/^[A-Z0-9][A-Z0-9\-\/. ]{3,29}$/i.test(t) && goodRef(t) && / /.test(t) && !/\d{1,2}\.\d{1,2}\.\d{2,4}/.test(t)) return t.replace(/\s{2,}/g, ' '); return (t.match(REFTOK) || [])[1]; };
    for (let i = 0; i < lines.length && !r.ref; i++) {
      for (const sg of lines[i].segs) {
        const head = /^(auftrag|bestellung|order|purchase order)\s*:?$/i.test(sg.t);
        const m = head ? [sg.t] : sg.t.match(REFKW); if (!m) continue;
        if (head) m.index = 0;
        const rest = sg.t.slice(m.index + m[0].length).replace(/^[\s.:#]+/, '').replace(/^\([^)]*\)\s*/, '');
        let t1 = tok(rest);
        if (!goodRef(t1) && !rest) { const nxt = lines[i].segs.find(z => z.x > sg.x + 5 && z.x < sg.x + 260); t1 = nxt && tok(nxt.t); }
        if (!goodRef(t1) && !rest) for (let k = i + 1; k <= i + 3 && k < lines.length && !goodRef(t1); k++) { const z = lines[k].segs.find(z => Math.abs(z.x - sg.x) < 120); t1 = z && tok(z.t); }
        if (goodRef(t1)) { r.ref = t1.replace(/\/$/, ''); break; }
      }
    }
    r.invMail = ((text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).map(x => x.toLowerCase().replace(/\.+$/, '')).find(x => /^(rechnung|xrechnung|invoice|eingangsrechnung|rechnungseingang|kreditoren)/.test(x) && !OWN.test(x)) || '');
    const lw = text.match(/leitweg[-\s]?id\s*[:.]?\s*(\d{2,12}(?:\s?-\s?[0-9A-Z]{1,30})?\s?-\s?\d{2})\b/i); r.leitweg = lw ? lw[1].replace(/\s/g, '') : '';
    const om = text.match(/angebot(?:s)?[-\s]?(?:nr\.?|nummer)?\s*[.:#]?\s*(\d{5,6})/i); if (om) r.offer = Number(om[1]);
    const km = text.match(/unsere\s+kunden(?:nummer|nr\.?)\s*(?:bei\s+ihnen)?\s*[.:]?\s*(\d{2,6})\b/i); if (km) r.custNo = Number(km[1]);
    if (/brutto|inkl\.?\s*(mwst|ust)/i.test(text) && !/netto|zzgl\.?\s*(mwst|ust)|exkl|ohne\s+(mwst|ust)/i.test(text)) r.net = false;
    for (let i = 0; i < lines.length && !r.ship; i++) { const s = lines[i].segs.find(s => ADR_KW.test(s.t)); if (s) r.ship = parseAddrBlock(blockAt(lines, i, s.x, ADR_KW)); }
    for (let i = 0; i < lines.length && !r.bill; i++) { const s = lines[i].segs.find(s => BILL_KW.test(s.t)); if (s) r.bill = parseAddrBlock(blockAt(lines, i, s.x, BILL_KW)); }
    // Absenderzeile „Firma · Straße 1 · 12345 Ort“ / „Firma - Postfach 1 - 12345 Ort“
    let sender = null;
    for (let i = 0; i < Math.min(lines.length, 60) && !sender; i++) for (const s of lines[i].segs) {
      if (OWN.test(s.t) || ADR_KW.test(s.t)) continue;
      const one = s.t.replace(/^(bestellung|bestellung\s+nr\.?\s*\S+)\s+/i, '').split(/\s[·•|,–\-»«°+®]{1,2}\s/).map(x => x.trim().replace(/^D-\s?(?=\d{5}\s)/, '')).filter(Boolean);
      if (one.length >= 3 && one.some(x => /^\d{5}\s/.test(x))) {
        // „Firma · Postfach 1 · 12345 Ort · Straße 2 · 12346 Ort“ → Hausadresse statt Postfach
        const pz = one.map((x, k) => /^\d{5}\s/.test(x) ? k : -1).filter(k => k > 0);
        const cands = pz.map(k => parseAddrBlock([one[0], one[k - 1], one[k]])).filter(Boolean);
        const a = cands.find(c => !/postfach/i.test(c.address1)) || cands[0];
        if (a && (!sender || /postfach/i.test(sender.address1))) { sender = a; if (!/postfach/i.test(a.address1)) break; }
      }
    }
    if (!r.bill) r.bill = sender;
    r.firmHints = [sender && sender.name1, r.bill && r.bill.name1, r.ship && r.ship.name1].filter(Boolean);
    // ---- Artikel: Positionen können über mehrere Zeilen gehen (Menge/Preis in einer Zeile, Artikelnummer darunter oder umgekehrt)
    const PRICE = /\d{1,3}(?:\.\d{3})*,\d{2,4}\b|\b\d+\.\d{1,2}\b/g;
    const QTY = /(\d+(?:[.,]\d+)?)\s*(?:stk\.?|stück|st\.?|stck\.?|pcs|pc\.?|x\b|vpe|pack|einheit(?:\(en\)|en)?|me\b)(?![a-zäöü])/i;
    const norm = s => s.toLowerCase().replace(/silk[\s\-]?a(?=[\s\-]|$)/g, 'silk-a').replace(/×/g, 'x').replace(/(\d+)\s*x\s*(\d+)(?:\s*cm)?/g, (m, a, b) => Math.min(+a, +b) + 'x' + Math.max(+a, +b));
    const ED = ['silk-a', 'greensilk', 'green silk', 'gold', 'black', 'silk'];
    const edOf = s => { s = norm(s); return ED.find(e => s.includes(e)) || ''; };
    const findV = t => {
      const ex = t.match(/ihre\s+(?:art(?:ikel)?\.?[-\s]?nr\.?|artikelnummer|materialnummer|mat\.?-?nr\.?)\s*:?\s*([A-Z0-9][A-Z0-9\-]{2,})/i);
      if (ex) { const k = ex[1]; if (cat.byNr[k.toLowerCase()]) return { v: cat.byNr[k.toLowerCase()], hit: k }; if (cat.byEan[k]) return { v: cat.byEan[k], hit: k }; }
      const toks = t.split(/[\s|;:]+/).map(x => x.replace(/^[^\w]+|[^\w]+$/g, '')).filter(Boolean);
      for (const k of toks) { const c = cat.byNr[k.toLowerCase()]; if (c && (!/^\d{5}$/.test(k) || !new RegExp('\\b' + k + '\\s+[A-ZÄÖÜ][a-zäöüß]{3,}').test(t) || /\d+,\d{2}/.test(t))) return { v: c, hit: k }; }
      for (const k of toks) if (/^\d{8}$|^\d{13}$/.test(k) && cat.byEan[k]) return { v: cat.byEan[k], hit: k };
      return null;
    };
    // Feste Zuordnung, wenn es einen Artikel mehrfach gibt (Vorgabe Keycoon 16.12.2026)
    const PREFER = { 'black|33x33': '105038', 'black|46x46': '103974', 'black|60x70': '103626', 'black|70x100': '104208' };
    const fuzzy = t => {
      { const ed = edOf(t), sz = (norm(t).match(/\b\d+x\d+\b/) || [])[0]; const nr = PREFER[ed + '|' + sz]; if (nr && cat.byNr[nr]) return { v: cat.byNr[nr], sure: true }; }
      const best = fuzzy2(t); return best ? { v: best, sure: false } : null;
    };
    const fuzzy2 = t => {
      const lw = new Set(norm(t).split(/[^a-zäöüß0-9x\-]+/).filter(w => w.length >= 3)), ed = edOf(t);
      let best = null, bs = 0, second = 0;
      cat.vars.forEach(c => { if (ed && edOf(c._name) !== ed) return; if (!ed && edOf(c._name) && /firemat/i.test(t) === false) return; const nw = norm(c._name).split(/[^a-zäöüß0-9x\-]+/).filter(w => w.length >= 3); let s = 0, size = false; nw.forEach(w => { if (lw.has(w)) { s += /\dx\d/.test(w) ? 3 : 1; if (/\dx\d/.test(w)) size = true; } }); if (/\dx\d/.test(norm(t)) && !size) return; if (s > bs) { second = bs; bs = s; best = c; } else if (s > second) second = s; });
      return best && bs >= 4 && bs > second ? best : null;
    };
    const info = raw => {
      const t = raw.replace(/\b\d{1,2}\.\d{1,2}\.\d{2,4}\b/g, ' ');
      const qm = t.match(QTY); const qty = qm ? deNum(qm[1]) : 0;
      const tp = qm ? t.replace(qm[0], ' ') : t;
      const prices = (tp.match(PRICE) || []).map(deNum).filter(n => n > 0);
      const dm = t.match(/(\d+(?:,\d+)?)\s*%/); const disc = dm && ![19, 7, 20, 0].includes(deNum(dm[1])) ? deNum(dm[1]) : 0;
      return { t, qty, prices, disc, noise: /(summe|gesamt|mwst|ust\b|umsatzsteuer|versand|porto|fracht|rabattsumme|skonto|uhr\b|lieferbed|zahlungsbed|mehrwertsteuer|iban|bic|nettobetrag|seite:?\s*\d)/i.test(t) };
    };
    const unitPrice = (prices, qty) => prices.length >= 2 ? (prices.find(p => prices.some(q => q !== p && Math.abs(q - p * (qty || 1)) < 0.05)) || prices[prices.length - 2]) : (prices[0] || 0);
    let cur = null, buf = []; const done = [];
    const close = () => { if (cur) done.push(cur); cur = null; };
    lines.forEach((l, idx) => {
      if (/^[_=\-\s]{8,}$/.test(l.txt)) { close(); buf = []; return; }
      if (/vilbeler|60388|DE ?254 ?290 ?293/i.test(l.txt) && !/\d+,\d{2}/.test(l.txt)) return;
      const f = info(l.txt), m = findV(f.t), hasQP = !f.noise && f.prices.length && (f.qty || f.prices.length >= 2);
      if (m) {
        if (cur && !cur.v && cur.prices && idx - cur.idx <= 4) { cur.v = m.v; cur.sure = true; close(); return; }
        const lastD = done[done.length - 1]; if (!cur && lastD && lastD.v && lastD.prices && lastD.prices.length && idx - lastD.idx <= 3 && !f.prices.length && !f.qty) return; // 2. Kennung derselben Position (z. B. EAN unter der Art.-Nr.)
        buf = []; close(); cur = { v: m.v, sure: true, idx, qty: f.qty, prices: f.noise ? [] : f.prices, disc: f.disc, line: l.txt };
        if (cur.prices.length) close(); return;
      }
      if (hasQP) {
        if (cur && cur.v && !cur.prices.length && idx - cur.idx <= 3) { cur.qty = cur.qty || f.qty; cur.prices = f.prices; cur.disc = cur.disc || f.disc; close(); return; }
        close(); cur = { v: null, idx, qty: f.qty, prices: f.prices, disc: f.disc, line: l.txt, desc: buf.slice(-6), pre: buf.length > 0 }; buf = []; return;
      }
      if (cur && !cur.v && cur.desc && !cur.pre && idx - cur.idx <= 4 && !f.noise) cur.desc.push(l.txt);
      else if (!f.noise && !/^[_=\-\s]+$/.test(l.txt)) buf.push(l.txt); else buf = [];
    });
    close();
    done.forEach(c => {
      if (!c.v) { const fz = fuzzy([...(c.desc || []), c.line].join(' ')); if (fz) { c.v = fz.v; c.sure = fz.sure; c.rule = fz.sure; } }
      if (!c.v) {
        if (c.qty || c.prices.length >= 2) {
          const txt = (c.line + ' ' + (c.desc || []).join(' ')).replace(/\s+/g, ' ').trim();
          // reine Summenzeile ohne Beschreibung nicht melden
          if (/[a-zäöü]{4,}/i.test(txt.replace(/stück|stk|einheit/gi, '')) && !/basispreis|grüß|gesamt/i.test(txt)) r.unmatched.push(txt.replace(/[_=]{3,}/g, '').trim());
        }
        return;
      }
      let qty = c.qty, price = 0;
      if (!qty && c.prices.length >= 2) { const last = Math.max(...c.prices); const p = c.prices.find(p => p < last && Math.abs(last / p - Math.round(last / p)) < 0.01); if (p) { qty = Math.round(last / p); price = p; } }
      qty = qty || 1; price = price || unitPrice(c.prices, qty);
      r.items.push({ v: c.v, qty, price, disc: c.disc || 0, line: c.line, sure: c.sure });
    });
    return r;
  }
  async function importPdf(file) {
    const box = $('#pdf-res'); box.style.display = ''; box.className = 'pdfres'; box.innerHTML = '⏳ Lese PDF …';
    try {
      const onOcr = (p, n) => { box.innerHTML = `⏳ Seite ${p} ist eingescannt – Texterkennung läuft (ca. 5–15 Sek.) …`; };
      let lines;
      try { [lines] = await Promise.all([file.arrayBuffer().then(b => pdfLines(new Uint8Array(b), onOcr)), loadCatalog()]); }
      catch (e) { box.className = 'pdfres err'; box.innerHTML = '✖ Eingescannte PDF – Texterkennung nicht möglich: ' + esc(e.message) + '. Bitte von Hand eingeben.'; return; }
      const cat = CATALOG;
      if (!lines.length) { box.className = 'pdfres err'; box.innerHTML = '✖ In der PDF wurde kein Text gefunden – bitte von Hand eingeben.'; return; }
      const r = parseOrderPdf(lines, cat);
      const log = [];
      // Kunde suchen
      let found = null, how = '';
      const q = async s => { try { return (await api('/rest/accounts/contacts?itemsPerPage=5&with=accounts,options&fullText=' + encodeURIComponent(s))).entries || []; } catch (e) { return []; } };
      if (r.offer) { try { const ofr = await api('/rest/orders/' + r.offer + '?with[]=orderReferences'); const cid = ((ofr.relations || []).find(x => x.referenceType === 'contact') || {}).referenceId; if (ofr.typeId === 7 && cid) { const c = await api('/rest/accounts/contacts/' + cid + '?with[]=accounts&with[]=options'); if (c && c.id) { found = c; how = 'Angebot ' + r.offer; } } } catch (e) {} }
      if (!found && r.custNo) { try { const c = await api('/rest/accounts/contacts/' + r.custNo + '?with[]=accounts&with[]=options'); if (c && c.id) { found = c; how = 'Kundennummer ' + r.custNo; } } catch (e) {} }
      for (const e of r.emails) { if (found) break; const l = await q(e); if (l.length) { found = l[0]; how = 'E-Mail ' + e; break; } }
      if (!found && r.vat) { const l = await q(r.vat); if (l.length) { found = l[0]; how = 'USt-ID ' + r.vat; } }
      let similar = null;
      for (const n of [...new Set(r.firmHints)]) {
        if (found) break; const l = await q(n.slice(0, 40)); if (l.length !== 1) continue;
        // nur über den Firmennamen gefunden: bloß übernehmen, wenn die Adresse aus der PDF dort hinterlegt ist (sonst andere Abteilung/anderer Standort)
        const adrs = [...await api(`/rest/accounts/contacts/${l[0].id}/addresses?typeId=1`).catch(() => []), ...await api(`/rest/accounts/contacts/${l[0].id}/addresses?typeId=2`).catch(() => [])];
        if ([r.bill, r.ship].filter(Boolean).some(a => adrs.some(x => sameAdr(x, a)))) { found = l[0]; how = 'Firma „' + n + '“ + Adresse'; }
        else similar = { c: l[0], n };
      }
      if (found) {
        if (MODE !== 'find') root.querySelector('#c-kunde .tabs button[data-m=find]').click();
        await pickCustomer(found); await loadHist(CUST);
        log.push(`✔ Kunde gefunden (${esc(how)}): <b>${esc(CUST.name)}</b> · Kunde ${found.id}`);
        if (r.bill) {
          const hb = (CUST.bills || []).find(a => sameAdr(a, r.bill));
          if (hb) {
            if (hb.id !== CUST.billId) { CUST.billId = hb.id; CUST.bill = hb; addrForm($('#a-bill'), hb); billSelect(); }
            log.push('✔ Rechnungsadresse: hinterlegte Adresse passend zur PDF gewählt');
            // Name/Firma so wie in der PDF (z. B. mit „GmbH“), Rechnungs-Mail aus der PDF – wird beim Erstellen am Kunden gespeichert
            const pb = pdfAddr(r.bill), cur = readAddr($('#a-bill')), nm = x => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
            const nameDiff = ['name1', 'name4'].some(k => pb[k] && nm(pb[k]) !== nm(cur[k])) || (pb.name2 || pb.name3) && (nm(pb.name2) !== nm(cur.name2) || nm(pb.name3) !== nm(cur.name3));
            const mailDiff = r.invMail && nm(r.invMail) !== nm(cur.email);
            if (nameDiff || mailDiff) {
              const nb = Object.assign({}, cur);
              if (nameDiff) ['name1', 'name2', 'name3', 'name4'].forEach(k => nb[k] = pb[k] || '');
              if (mailDiff) nb.email = r.invMail;
              addrForm($('#a-bill'), nb);
              if (nameDiff) log.push(`✔ Firmenname wie in der PDF: <b>${esc([pb.name1, pb.name4, pb.name2, pb.name3].filter(Boolean).join(' '))}</b> (bisher: ${esc([cur.name1, cur.name4, cur.name2, cur.name3].filter(Boolean).join(' '))}) – wird beim Erstellen am Kunden gespeichert`);
              if (mailDiff) log.push(`✔ Rechnungs-E-Mail aus der PDF: <b>${esc(r.invMail)}</b>${cur.email ? ` (bisher: ${esc(cur.email)})` : ''}`);
            }
          }
          else log.push(`⚠ Rechnungsadresse aus der PDF (<b>${esc([r.bill.address1, r.bill.address2].join(' ') + ', ' + r.bill.postalCode + ' ' + r.bill.town)}</b>) ist beim Kunden nicht hinterlegt – bitte prüfen`);
          // Lieferadressen-Liste neu (ohne aktuelle Rechnungsadresse)
          CUST.ships = (CUST.shipsAll || CUST.ships || []);
        }
        if (r.ship) {
          const dd = $('#a-shipdd');
          const pool = [...(CUST.ships || []), ...(CUST.bills || [])];
          if (sameAdr(CUST.bill, r.ship)) { dd.value = 'same'; dd.onchange(); log.push('✔ Lieferadresse = Rechnungsadresse'); }
          else { const hit = pool.find(a => sameAdr(a, r.ship)); if (hit) { if (![...dd.options].some(o => o.value == hit.id)) { CUST.ships = [...(CUST.ships || []), hit]; shipSelect(String(hit.id)); } dd.value = String(hit.id); dd.onchange(); log.push('✔ Lieferadresse: hinterlegte Adresse passend zur PDF gewählt'); } else { dd.value = 'new'; dd.onchange(); addrForm($('#a-ship'), r.ship); log.push('⚠ Lieferadresse aus PDF als <b>neue Lieferadresse</b> eingetragen – bitte prüfen'); } }
        }
      } else {
        root.querySelector('#c-kunde .tabs button[data-m=new]').click();
        const b = r.bill || r.ship || {};
        $('#n-firma').value = splitFirm(b.name1)[0]; $('#n-vn').value = b.name2 || ''; $('#n-nn').value = b.name3 || ''; $('#n-mail').value = r.emails[0] || ''; $('#n-vat').value = r.vat || '';
        addrForm($('#a-bill'), Object.assign({ email: r.invMail || r.emails[0] || '' }, pdfAddr(b)));
        if (r.ship && r.bill && (r.ship.postalCode !== r.bill.postalCode || r.ship.address1 !== r.bill.address1 || (r.ship.name3 || r.ship.address3) && !(r.bill.name3 || r.bill.address3))) { $('#a-same').checked = false; $('#a-same').onchange(); addrForm($('#a-ship'), r.ship); }
        log.push('⚠ Kunde nicht in Plenty gefunden → <b>Neuer Kunde</b> vorausgefüllt – bitte Daten prüfen' + (r.emails[0] ? '' : ' (keine E-Mail in der PDF)'));
        if (similar) log.push(`ℹ Ähnlicher Kunde: <b>${esc(((similar.c.firstName || '') + ' ' + (similar.c.lastName || '')).trim())}</b> · Kunde ${similar.c.id} (Firma „${esc(similar.n)}“, aber andere Adresse) – falls derselbe Kunde, oben unter „Kunde suchen“ wählen`);
        gate();
      }
      // Artikel
      if (r.items.length) {
        for (const it of r.items) {
          const v = it.v, gross = it.price > 0 ? r4(r.net ? it.price * VAT : it.price) : priceOf(v);
          POS.push({ vid: v.id, itemId: v.itemId, number: v.number, name: v._name || v.number, qty: it.qty || 1, price: gross, disc: it.disc || 0, pdf: it.sure ? 'ok' : 'unsicher' });
        }
        renderPos(); gate();
        const uns = r.items.filter(i => !i.sure).length;
        log.push(`✔ ${r.items.length} Artikel übernommen (Preise ${r.net ? 'netto' : 'brutto'} aus PDF)${uns ? ` · <b style="color:#b05a00">${uns} unsicher zugeordnet – bitte prüfen</b>` : ''}`);
      } else log.push('⚠ Keine Artikel erkannt – bitte von Hand hinzufügen');
      if (r.unmatched.length) log.push('⚠ Nicht zugeordnet (bitte von Hand):<br>' + r.unmatched.slice(0, 8).map(s => '· ' + esc(s.slice(0, 120))).join('<br>'));
      if (r.offer) log.push(`ℹ Bestellung bezieht sich auf <b>Angebot ${r.offer}</b>` + (OFFERS.some(o => o.id === r.offer) ? ' – wird beim Erstellen damit verknüpft' : ''));
      if (r.offer && OFFERS.some(o => o.id === r.offer)) { OFFER_SRC = r.offer; offerBanner(); }
      if (r.ref) { $('#f-ref').value = r.ref; log.push('✔ Bestellnummer des Kunden: <b>' + esc(r.ref) + '</b>'); }
      if (r.leitweg) { const n = $('#f-note'); if (!n.value.includes(r.leitweg)) n.value = (n.value ? n.value + '\n' : '') + 'Leitweg-ID: ' + r.leitweg; log.push('⚠ <b>Leitweg-ID ' + esc(r.leitweg) + '</b> (öffentlicher Auftraggeber – Rechnung als XRechnung mit dieser ID) – in die Notiz übernommen'); }
      if (r.invMail && !found) log.push('✔ Rechnungen per E-Mail an: <b>' + esc(r.invMail) + '</b> (in der Rechnungsadresse eingetragen)');
      if (lines.ocr) log.push(`ℹ ${lines.ocr === 1 ? 'Seite war' : lines.ocr + ' Seiten waren'} eingescannt → per Texterkennung gelesen – <b>bitte Mengen und Preise besonders prüfen</b>`);
      $('#f-type').value = '1'; $('#f-type').dispatchEvent(new Event('change'));
      box.innerHTML = `<b>📄 ${esc(file.name)} eingelesen</b> – bitte alles prüfen, dann unten „Auftrag erstellen“.<br>${log.join('<br>')}<details style="margin-top:6px"><summary>Text der PDF anzeigen</summary><pre style="white-space:pre-wrap;font-size:11px;max-height:260px;overflow:auto">${esc(lines.map(l => l.txt).join('\n'))}</pre></details>`;
    } catch (e) { box.className = 'pdfres err'; box.innerHTML = '✖ PDF konnte nicht gelesen werden: ' + esc(e.message); }
  }
  $('#pdf-file').onchange = e => { const f = e.target.files[0]; if (f) importPdf(f); e.target.value = ''; };
  const drop = $('#pdf-drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); const f = [...e.dataTransfer.files].find(f => /pdf$/i.test(f.name) || f.type === 'application/pdf'); if (f) importPdf(f); };
  drop.onclick = () => $('#pdf-file').click();

  function reset() {
    ORDER = null; EDIT = false; fillStatus(); payTerms(); applyState();
    CUST = null; HIST = {}; HIST_FOR = null; OFFERS = []; OFFER_SRC = null; offerBanner(); POS = []; renderPos(); $('#pdf-res').style.display = 'none';
    ['#k-q', '#n-firma', '#n-vat', '#n-vn', '#n-nn', '#n-mail', '#n-tel', '#f-ref', '#f-note', '#f-doctext'].forEach(s => $(s).value = ''); $('#n-ziel').value = '14'; $('#n-valuta').value = '14'; $('#n-class').value = String(B2B); syncErech();
    $('#p-ship').value = '0'; $('#p-shipn').value = '0,00'; $('#k-sel').innerHTML = ''; $('#k-hits').style.display = 'none';
    $('#a-form').style.display = MODE === 'new' ? '' : 'none'; $('#a-hint').style.display = MODE === 'new' ? 'none' : '';
    if (MODE === 'new') addrForm($('#a-bill'), { countryId: 1 });
    $('#a-shipsel').style.display = 'none'; $('#a-billsel').style.display = 'none'; $('#a-shipnew').checked = false;
    $('#a-same').checked = true; $('#a-shipwrap').style.display = 'none'; $('#a-ship').innerHTML = ''; $('#a-shipmail').value = ''; $('#a-shipmailwrap').style.display = '';
    $('#c-done').style.display = 'none'; $('#f-msg').innerHTML = ''; total();
    root.querySelector('.wrap').scrollTop = 0; gate();
  }
  $('#f-reset').onclick = () => { if (confirm('Alle Eingaben leeren?')) reset(); };
})();
