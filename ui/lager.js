/* Keycoon – Reiter „Lagerbestand“ (v0.7.3, 14.12.2026)
   Lagerbestand Lager 102 auf Knopfdruck: Artikel-Nr., Name, EAN, physischer / reservierter / verfügbarer Bestand,
   EK netto (Einkaufspreis aus dem Artikel, KEIN Durchschnitts-EK) und Warenwert.
   Pakete/Sets zählen nicht in Menge und Warenwert (Bestand ergibt sich aus den Einzelartikeln).
   Datei: CSV für Excel (Semikolon, UTF-8), Name mit Datum und Uhrzeit. */
(async () => {
  if (window.__QE) { window.__QE.remove(); }
  let TOKEN = null; try { TOKEN = localStorage.accessToken; } catch (e) {}
  if (!TOKEN) { try { TOKEN = window.parent.localStorage.accessToken; } catch (e) {} }
  if (!TOKEN) { try { TOKEN = window.top.localStorage.accessToken; } catch (e) {} }
  if (!TOKEN) { alert('Keycoon: Bitte zuerst in Plenty einloggen.'); return; }
  const H = { Authorization: 'Bearer ' + TOKEN };
  const api = async url => { const r = await fetch(url, { headers: H }); if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); };
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const eur = n => (Number(n) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const int = n => (Number(n) || 0).toLocaleString('de-DE');
  const pad = n => String(n).padStart(2, '0');
  const WAREHOUSE = 102;

  const root = document.createElement('div'); window.__QE = root;
  root.innerHTML = `
<style>
#kl{position:fixed;inset:0;z-index:2147483000;background:#f4f6f8;font:13px/1.35 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2a33;display:flex;flex-direction:column}
#kl nav.top{display:flex;gap:4px;padding:6px 12px 0;background:#102a36}
#kl nav.top a{color:#cfe0e8;text-decoration:none;padding:7px 18px;border-radius:6px 6px 0 0;font-weight:600;background:#1b3340}
#kl nav.top a:hover{background:#24475a;color:#fff}
#kl nav.top a.on{background:#173f52;color:#fff;box-shadow:inset 0 3px 0 #2e9a6b}
#kl .bar{background:#173f52;color:#fff;padding:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
#kl button{padding:9px 18px;border:0;border-radius:5px;background:#2e9a6b;color:#fff;cursor:pointer;font:inherit;font-weight:700;font-size:15px}
#kl button:disabled{opacity:.5}
#kl a.dl{padding:9px 18px;border-radius:5px;background:#2e7d9a;color:#fff;text-decoration:none;font-weight:700;font-size:15px}
#kl .wrap{flex:1;overflow:auto;padding:12px}
#kl .sum{display:flex;gap:14px;margin-bottom:12px;flex-wrap:wrap}
#kl .sum div{background:#fff;border-radius:8px;padding:10px 16px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
#kl .sum b{display:block;font-size:20px}
#kl table{border-collapse:collapse;width:100%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12)}
#kl th{background:#dfe6ea;text-align:left;padding:6px;position:sticky;top:0;white-space:nowrap}
#kl td{padding:5px 6px;border-bottom:1px solid #e6ebee}
#kl td.r,#kl th.r{text-align:right;white-space:nowrap}
#kl tr.neg td{background:#fde2e2}#kl tr.pk td{color:#999}
#kl .info{color:#cfe0e8}
#kl .err{color:#ffb3b3;font-weight:700}
</style>
<div id="kl">
 <nav class="top"><a href="index.html?tab=p">Preise</a><a href="index.html?tab=c">Eigenschaften</a><a href="index.html?tab=o">Offene Aufträge</a><a href="index.html?tab=s">Auftragssuche</a><a href="index.html?tab=n">Neuer Auftrag</a><a class="on" href="index.html?tab=l">Lagerbestand</a></nav>
 <div class="bar"><button id="l-go">📦 Lagerbestand jetzt erstellen</button><span id="l-dl"></span><span class="info" id="l-info">Lager Keycoon (102) · Bewertung mit dem Einkaufspreis aus dem Artikel</span></div>
 <div class="wrap"><div id="l-res"></div></div>
</div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);

  async function pages(url) {
    const f = await api(url + '&page=1');
    const out = [f]; const ps = []; for (let p = 2; p <= (f.lastPageNumber || 1); p++) ps.push(p);
    for (let i = 0; i < ps.length; i += 6) out.push(...await Promise.all(ps.slice(i, i + 6).map(p => api(url + '&page=' + p))));
    return out.flatMap(j => j.entries || []);
  }
  async function build() {
    $('#l-go').disabled = true; $('#l-dl').innerHTML = ''; $('#l-info').textContent = 'lade Bestände und Artikeldaten …';
    try {
      const now = new Date();
      const [stock, vars, items] = await Promise.all([
        pages(`/rest/stockmanagement/stock?warehouseId=${WAREHOUSE}&itemsPerPage=250`),
        pages('/rest/items/variations?itemsPerPage=250&with=variationBarcodes'),
        pages('/rest/items?itemsPerPage=250&lang=de'),
      ]);
      const V = {}; vars.forEach(v => V[v.id] = v); const I = {}; items.forEach(i => I[i.id] = i);
      const iname = id => { const it = I[id]; if (!it) return ''; const t = (it.texts || []).find(x => x.lang === 'de') || (it.texts || [])[0]; return t ? t.name1 : ''; };
      const rows = stock.map(s => {
        const v = V[s.variationId] || {};
        const pk = v.bundleType === 'bundle';
        const ek = Number(v.purchasePrice) || 0;
        const phys = Number(s.stockPhysical) || 0;
        return { nr: v.number || '', itemId: s.itemId, varId: s.variationId, name: (v.name || iname(s.itemId) || '').trim(), ean: ((v.variationBarcodes || []).find(b => b.code) || {}).code || '',
          phys, res: Number(s.reservedStock) || 0, net: Number(s.stockNet) || 0, ek, wert: pk ? 0 : Math.round(phys * ek * 100) / 100, pk, aktiv: !!v.isActive };
      }).filter(r => r.phys || r.res || r.net).sort((a, b) => String(a.nr).localeCompare(String(b.nr), 'de', { numeric: true }));
      const echt = rows.filter(r => !r.pk);
      const sumQ = echt.reduce((a, r) => a + r.phys, 0), sumW = echt.reduce((a, r) => a + r.wert, 0);
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
      const deStamp = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())} Uhr`;
      // CSV für Excel: Semikolon, Dezimalkomma, UTF-8 mit BOM
      const c = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const n = v => String(Math.round(v * 100) / 100).replace('.', ',');
      const lines = [`Lagerbestand Lager Keycoon (${WAREHOUSE});Stand ${deStamp};Bewertung: EK aus dem Artikel`, '',
        ['Artikel-Nr.', 'Artikel-ID', 'Varianten-ID', 'Name', 'EAN', 'Physischer Bestand', 'Reserviert', 'Verfügbar (netto)', 'EK netto', 'Warenwert netto', 'Hinweis'].join(';'),
        ...rows.map(r => [c(r.nr), r.itemId, r.varId, c(r.name), c(r.ean ? '="' + r.ean + '"' : ''), r.phys, r.res, r.net, n(r.ek), n(r.wert), r.pk ? 'Paket (Bestand abgeleitet, nicht im Warenwert)' : r.aktiv ? '' : 'inaktiv'].join(';')),
        '', `;;;Summe (ohne Pakete);;${sumQ};;;;${n(sumW)};`];
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const fname = `Lagerbestand_${stamp}.csv`;
      $('#l-dl').innerHTML = `<a class="dl" href="${URL.createObjectURL(blob)}" download="${fname}">⬇ ${fname}</a>`;
      $('#l-info').textContent = `Stand ${deStamp} · ${rows.length} Positionen mit Bestand`;
      $('#l-res').innerHTML = `<div class="sum"><div>Stück (ohne Pakete)<b>${int(sumQ)}</b></div><div>Warenwert netto<b>${eur(sumW)}</b></div><div>Negative Bestände<b>${rows.filter(r => r.phys < 0 || r.net < 0).length}</b></div></div>
        <table><thead><tr><th>Artikel-Nr.</th><th>Name</th><th>EAN</th><th class="r">Physisch</th><th class="r">Reserviert</th><th class="r">Verfügbar</th><th class="r">EK netto</th><th class="r">Warenwert</th><th>Hinweis</th></tr></thead><tbody>
        ${rows.map(r => `<tr class="${r.phys < 0 || r.net < 0 ? 'neg' : ''}${r.pk ? ' pk' : ''}"><td>${esc(r.nr)}</td><td>${esc(r.name)}</td><td>${esc(r.ean)}</td><td class="r">${int(r.phys)}</td><td class="r">${int(r.res)}</td><td class="r">${int(r.net)}</td><td class="r">${eur(r.ek)}</td><td class="r">${r.pk ? '–' : eur(r.wert)}</td><td>${r.pk ? 'Paket' : r.aktiv ? '' : 'inaktiv'}</td></tr>`).join('')}
        </tbody></table>`;
    } catch (e) { $('#l-info').innerHTML = '<span class="err">✖ ' + esc(e.message) + '</span>'; }
    $('#l-go').disabled = false;
  }
  $('#l-go').onclick = build;
})();
