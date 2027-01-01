/* Oberfläche des Betreuungskalenders. Rechnen steht in plan.js, Speichern läuft über window.claude (geteilte Datenbank).
   In Claude kommt window.claude von dort, in der eigenständigen Fassung aus web/heim.js. Nur dort gibt es auch window.heim: Mitteilungen, Geräte, Einladungen.
   Ablage in der Datenbank:
     config/plan               feste Angaben: Namen, Zeiten, Urlaubstage. Die App liest sie nur.
     grundplan/<id>            gemeinsamer Startplan in Teilen, Reihenfolge nach nr. Die App liest ihn nur.
     schliesstage/<id>         Schließtage von Kita und Schule. Die App liest sie nur.
     ferien/nrw                neue oder geänderte Ferientermine, die jemand mit „Ferien aktualisieren“ übernommen hat
     vorschlaege/<id>          verschickte Wunschpläne mit Stand: offen, angenommen, abgelehnt, zurueck, ersetzt
     kommentare/<id>           Antworten zu einem Vorschlag
     notizen/<id>              Notizen zu einem Tag
     data/users/<ich>/wunsch   mein Wunschplan, nur für mich sichtbar
     data/users/<ich>/stand    bis wann ich Antworten gelesen habe (gesehen) und welche Datei mit Arbeitszeiten ich zuletzt gespeichert habe (datei)
     data/users/<ich>/arbeit   meine Arbeitszeiten und Wege, nur für mich sichtbar. selbst = ich habe sie hier eingetragen, sonst war es Claude */
{
const P = Plan, heim = window.heim, $ = s => document.querySelector(s), PERS = ['a', 'b'], DREI = ['a', 'b', 'z'];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = { cfg: null, basis: [], vor: [], kom: [], not: [], zu: [], wunsch: null, ferien: null, arbeit: null, merker: {}, gesehen: 0 };
let db = null, uid = null, ich = 'a', bereit = false, stand = '', cfg = P.config();
/* Alles, was auf dem Bildschirm gerade eingestellt ist. Übersteht eine neue Version der Seite. v zählt hoch, wenn sich der Aufbau ändert, dann auch in web/heim.js.
   tage = aufgeklappte Tage im Kalender {von, bis, mehr}, wahl = angetippte Tage unter „Ferien“, w = Wunschplan, solange er noch gespeichert wird, zurueck = frühere Stände davon für „Rückgängig“,
   y = Stelle unter „Ferien“, an die man zurückkommt, probe = Takt, den jemand nur anschaut: Er liegt über dem Kalender und wird nirgends gespeichert, mo = Montag der Woche unter „Für dich“ */
let U = { v: 4, tab: 'kalender', monat: '', gewaehlt: false, wahl: [], mo: '', w: null, zurueck: [], y: 0, probe: '', sheet: null };

const nm = p => cfg.names[p] || '', beide = () => `${nm('a')} und ${nm('b')}`, kind = () => cfg.child;
const andere = p => p === 'a' ? 'b' : 'a', du = () => nm(andere(ich));
const wer = w => w === 'z' ? 'Beide' : w === 'g' ? 'Ganztag' : w === 'oa' ? cfg.omas.a : w === 'ob' ? cfg.omas.b : w === 'offen' || !w ? 'Noch offen' : nm(w);
const kurzname = w => P.oma(w) && wer(w).length > 7 ? 'Oma' : wer(w); // für enge Stellen
const farbe = w => ({ a: 'a', b: 'b', z: 'z', g: 'g', oa: 'oa', ob: 'ob', k: 'kita', w: 'kita' }[w] || 'offen');
const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const klon = x => JSON.parse(JSON.stringify(x));
const zeit = t => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}., ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`; };

/* ---------- Bilder ---------- */
const ZEICHEN = {
  kalender: '<path d="M4 8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM4 10.500h16M8.500 3v4M15.500 3v4"/>', sonne: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>',
  brief: '<path d="M3.500 8.500a2.500 2.500 0 0 1 2.500-2.500h12a2.500 2.500 0 0 1 2.500 2.500v7a2.500 2.500 0 0 1-2.500 2.500H6a2.500 2.500 0 0 1-2.500-2.500zM4.500 8l7.500 5.500L19.500 8"/>', hilfe: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.600 2.600 0 1 1 3.700 2.400c-.9.400-1.200 1-1.200 1.900M12 17v.1"/>',
  zurueck: '<path d="M14.500 5.500 8 12l6.500 6.500"/>', vor: '<path d="M9.500 5.500 16 12l-6.500 6.500"/>', zu: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>', haken: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', pfeil: '<path d="M4.500 12h14M13 6.500l5.500 5.500-5.500 5.500"/>',
  uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.500 2"/>',
  neu: '<path d="M20 11.500a8 8 0 0 0-14.500-4L3.500 9.500M3.500 4.500v5h5M4 12.500a8 8 0 0 0 14.500 4l2-2M20.500 19.500v-5h-5"/>', notiz: '<path d="M5 4.500h14v10L14 19.500H5zM14 19v-4.500h4.500"/>', frage: '<circle cx="12" cy="12" r="9" stroke-dasharray="3.500 3.500"/><path d="M10 9.800a2.200 2.200 0 1 1 3.100 2c-.8.300-1.100.8-1.100 1.500M12 16.200v.1"/>',
  spiel: '<path d="M8.500 5.500v13l10-6.500z" fill="currentColor"/>', halt: '<path d="M8.500 6.500v11M15.500 6.500v11" stroke-width="4"/>',
  haus: '<path d="M3.500 11.500 12 4.500l8.500 7M6 10v9.500h12V10"/>', mond: '<path d="M17.200 11.900A8.200 8.200 0 1 1 10.900 2.200a6.200 6.200 0 1 0 6.300 9.700z"/><path class="stern" d="M20 1.2L21.5 3.8L24.4 4.4L22.4 6.6L22.7 9.5L20 8.3L17.3 9.5L17.6 6.6L15.6 4.4L18.5 3.8z"/><path class="stern" d="M27 10.1L28.1 12L30.3 12.5L28.8 14.2L29.1 16.4L27 15.5L24.9 16.4L25.2 14.2L23.7 12.5L25.9 12z"/>', ranzen: '<path d="M6 20V10a6 6 0 0 1 12 0v10zM9.500 3.500h5M9 14h6v3.500H9z"/>',
  torte: '<path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15.500q2 2 4 0t4 0 4 0 4 0M12 11V7.500M12 4.500v.1"/>', rueck: '<path d="M8.500 13.500 4 9l4.500-4.500M4.500 9H14a5.500 5.500 0 0 1 0 11h-3.500"/>'
};
// Der Mond ist breiter als die anderen Bilder, damit zwei Sterne neben ihn passen: Auch das Kind soll den Kalender gern ansehen.
const ic = n => `<svg class="ic${n === 'mond' ? ' mond' : ''}" viewBox="0 0 ${n === 'mond' ? '31 20' : '24 24'}" aria-hidden="true">${ZEICHEN[n]}</svg>`;
const FERIENBILD = {
  ostern: '<ellipse cx="23" cy="25" rx="14" ry="18" fill="#cfb5f7"/><path d="M33 13a14 18 0 0 1-10 30 14 18 0 0 0 10-30z" fill="#a688de"/><circle cx="17" cy="18" r="3.500" fill="#ffcf4d"/><circle cx="26" cy="25" r="3.500" fill="#fff"/><circle cx="16" cy="32" r="3.500" fill="#6ec3f4"/><circle cx="26" cy="14" r="2.500" fill="#d6336c"/>',
  pfingsten: '<path d="M23 26v18" stroke="#69c08f" stroke-width="4" stroke-linecap="round"/><path d="M23 40q10-1 11-10-9 0-11 10z" fill="#8fd672"/><g fill="#f58fb5"><circle cx="23" cy="9" r="6.500"/><circle cx="32" cy="16" r="6.500"/><circle cx="28.500" cy="26" r="6.500"/><circle cx="17.500" cy="26" r="6.500"/><circle cx="14" cy="16" r="6.500"/></g><circle cx="23" cy="18.500" r="6" fill="#ffcf4d"/>',
  sommer: '<g stroke="#e9a81c" stroke-width="4" stroke-linecap="round"><path d="M23 3v5M23 38v5M3 23h5M38 23h5M8.900 8.900l3.500 3.500M33.600 33.600l3.500 3.500M37.100 8.900l-3.500 3.500M12.400 33.600l-3.500 3.500"/></g><circle cx="23" cy="23" r="11" fill="#ffcf4d"/><path d="M31 15.500a11 11 0 0 1-15 15 11 11 0 0 0 15-15z" fill="#e9a81c"/>',
  herbst: '<path d="M10 37C3 20 15 7 39 6c1 23-11 36-29 31z" fill="#ff9d5c"/><path d="M39 6c1 23-11 36-29 31z" fill="#e2763a"/><path d="M6 42C13 31 21 22 31 14M17 28.500l-3-8M23 21.500l-2-7M17 28.500l9 1.500M23 21.500l8 1" fill="none" stroke="#33254a" stroke-width="2.400" stroke-linecap="round"/>',
  geburtstag: '<path d="M23 5q4 5 0 8-4-3 0-8z" fill="#ff9d5c"/><path d="M21.500 13h3v7h-3z" fill="#6ec3f4"/><path d="M6 24a4 4 0 0 1 4-4h26a4 4 0 0 1 4 4v16H6z" fill="#f58fb5"/><path d="M6 24a4 4 0 0 1 4-4h26a4 4 0 0 1 4 4v3q-3 4-6 0-3 5-6 0-3 4-5 0-3 5-6 0-3 4-5.500 0-3 4-5.500 0z" fill="#fff3cf"/><path d="M3 39h40v4H3z" fill="#cfb5f7"/>',
  einschulung: '<path d="M10 14h26L25 43q-2 3-4 0z" fill="#6ec3f4"/><path d="M27 14h9L25 43q-1 1.500-2 1.500z" fill="#3e9fdb"/><path d="M9 14q-2-8 5-9 2-4 9-3 7-2 9 3 7 1 5 9z" fill="#ffcf4d"/><path d="M8 13h30v4H8z" fill="#d6336c"/><circle cx="19" cy="25" r="2.500" fill="#fff"/><circle cx="25" cy="31" r="2.500" fill="#ffcf4d"/>',
  feiertag: '<path d="M9 4v40" stroke="#a5673f" stroke-width="4" stroke-linecap="round"/><path d="M11 6q8-4 14 0t14 0v19q-8 4-14 0t-14 0z" fill="#f58fb5"/><path d="M11 12.500q8-4 14 0t14 0v6q-8 4-14 0t-14 0z" fill="#fff"/>',
  zu: '<path d="M14 21v-6a9 9 0 0 1 18 0v6" fill="none" stroke="#8b7ba5" stroke-width="4.500"/><path d="M7 24a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4z" fill="#cfb5f7"/><path d="M33 20h2a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4h-2z" fill="#a688de"/><circle cx="22" cy="29" r="3.500" fill="#33254a"/><path d="M20.500 30h3v7h-3z" fill="#33254a"/>',
  weihnachten: '<path d="M20 37h6v7h-6z" fill="#a5673f"/><path d="M23 7l11 13h-5l8 10h-5l5 8H9l5-8H9l8-10h-5z" fill="#69c08f"/><path d="M23 7l11 13h-5l8 10h-5l5 8H23z" fill="#45a071"/><circle cx="19" cy="24" r="2.300" fill="#ffcf4d"/><circle cx="28" cy="29" r="2.300" fill="#fdeaf1"/><circle cx="17" cy="33" r="2.300" fill="#d6336c"/><path d="M23 1l1.900 3.900 4.200.6-3 3 .7 4.200-3.800-2-3.800 2 .7-4.200-3-3 4.200-.6z" fill="#ffcf4d"/>'
};
const malbild = art => `<svg class="bildchen" viewBox="0 0 46 46" aria-hidden="true">${FERIENBILD[art] || ''}</svg>`, bildchen = f => malbild(f.id.split('-')[0]);

/* ---------- Pläne ----------
   Kein Plan ist fertig gespeichert, alle werden aus Grundplan und Änderungen berechnet:
     gilt     Grundplan und alles, was angenommen wurde
     unter    gilt und meine eigenen verschickten Vorschläge
     fuss     unter mit dem neuen Wochenrhythmus aus meinem Wunschplan
     meiner   fuss mit den einzelnen Tagen aus meinem Wunschplan. Das ist, was ich sehe.
              Schaue ich mir einen anderen Takt an, gilt für die normalen Wochen solange der.
   W ist mein Wunschplan ohne alles, was ohnehin schon so gilt. */
let ferien = P.FERIEN, gilt, unter, fuss, meiner, ja = [], eigene = [], W = { r: null, d: {}, re: null };
const nachNr = l => l.slice().sort((x, y) => x.nr - y.nr);
const wartende = () => D.vor.filter(p => p.status === 'offen').sort((x, y) => x.at - y.at);
const antwort = () => wartende().filter(p => p.by !== ich), meine = () => wartende().filter(p => p.by === ich);
const einig = () => !D.basis.length || D.vor.some(p => p.status === 'angenommen' && p.ganz); // Der ganze Plan ist abgemacht
const mach = l => P.plan(cfg, l, D.zu);
function rechne() {
  cfg = P.config({ ...D.cfg, ferien: D.ferien?.liste || [] }); for (const p of PERS) cfg.urlaub[p] = +cfg.urlaub[p] || 0;
  ferien = P.ferienliste(cfg);
  const w = U.w || D.wunsch || { d: {} };
  ja = [...nachNr(D.basis), ...D.vor.filter(p => p.status === 'angenommen').sort((x, y) => x.decidedAt - y.decidedAt)];
  eigene = [...ja, ...meine().filter(p => p.id !== w.re)];
  gilt = mach(ja); unter = mach(eigene); fuss = w.r ? mach([...eigene, { r: w.r }]) : unter;
  const r = w.r && P.range(w.r.from, P.add(w.r.from, 27)).some(s => fuss.rhythmus(s) !== unter.rhythmus(s)) ? w.r : null;
  W = { r, d: P.unterschied(w.d || {}, fuss), re: w.re || null };
  meiner = mach([...eigene, U.probe ? { ...W, r: { from: rhythmusAb(), pat: U.probe } } : W]);
}
// Ein neuer Rhythmus beginnt mit dem Plan oder am nächsten Montag. Der Takt, der ab dann in einem Plan gilt:
const rhythmusAb = () => { const mo = P.monday(P.add(P.today(), 7)), st = gilt.start(); return W.r ? W.r.from : st > mo ? st : mo; };
const gang = (plan, from = rhythmusAb()) => plan.gang(from) || P.MUSTER.fest.pat;
const wunschGruppen = () => P.gruppen(W.d, fuss, meiner), anzahl = () => (W.r ? 1 : 0) + wunschGruppen().length;
// Ein Tag, wie ich ihn sehe. stn, stc = Stand von Nacht und Tagesbetreuung: neu = mein Wunsch, vor = mein verschickter Vorschlag, "" = gilt
function tag(s) {
  const x = meiner.day(s), u = unter.day(s), g = gilt.day(s), st = k => x[k] !== u[k] ? 'neu' : u[k] !== g[k] ? 'vor' : '';
  return { ...x, stn: st('n'), stc: st('c') };
}
const anlass = s => P.anlaesse(cfg, s, s); // Geburtstag oder Einschulung
// Was ist an diesem Tag besonders? Anlass, Feiertag, Schließtag. Ferien stehen für sich.
const besonderes = d => [...anlass(d.s).map(x => [x.name, x.alter > 0 ? `${kind()} wird ${x.alter}.` : x.hinweis]), d.ft && [`Feiertag: ${d.ft}`], d.grund && !d.ferien && d.grund !== 'Einschulung' && [`Die ${ortName(d)} ist zu: ${d.grund}`]].filter(Boolean);
const notizen = s => D.not.filter(n => n.date === s).sort((x, y) => x.at - y.at);
const kommentare = p => D.kom.filter(k => k.p === p).sort((x, y) => x.at - y.at), kommNeu = p => D.kom.filter(k => k.p === p && k.by !== ich && k.at > D.gesehen).length;
const fremd = (von, bis) => antwort().filter(p => Object.keys(p.d || {}).some(s => von <= s && s <= bis));
const ortName = d => d.ort === 'schule' ? 'Schule' : 'Kita';
// Ein Zeitraum in einem Plan mit einem Wort
const tagwort = (plan, von, bis, amTag) => [...new Set(P.range(von, bis).map(s => { const d = plan.day(s); return wer(amTag && d.art === 'betreuung' ? d.c : d.n); }))].join(', ');
const statt = () => einig() ? 'Abgemacht ist' : 'Im Entwurf steht';

/* ---------- Bereiche ---------- */
const TABS = [['kalender', 'Kalender', 'kalender'], ['dich', 'Für dich', 'uhr'], ['ferien', 'Ferien', 'sonne'], ['vorschlaege', 'Vorschläge', 'brief'], ['hilfe', 'Hilfe', 'hilfe']];
/* Nur ändern, was wirklich anders ist. Würde die Seite jedes Mal neu gebaut, spränge sie in Safari nach oben. So geht auch kein Tipp verloren, der gerade dazwischenkommt,
   und Tastatur und Vorlese-Programm behalten ihre Stelle. gleiche() macht aus dem, was da ist (alt), was da sein soll (neu). Aufgeklapptes bleibt, wie es ist. */
const gemalt = new WeakMap(), marker = x => x.id || (x.dataset ? [x.dataset.act, x.dataset.v, x.dataset.von].join() : ''), passt = (x, y) => x.nodeName === y.nodeName && marker(x) === marker(y);
function gleiche(alt, neu) {
  let o = alt.firstChild; const weg = bis => { while (o !== bis) { const x = o; o = o.nextSibling; x.remove(); } };
  for (const n of [...neu.childNodes]) {
    if (o && !passt(o, n)) { let x = o.nextSibling; while (x && !passt(x, n)) x = x.nextSibling; if (x) weg(x); else { alt.insertBefore(n, o); continue; } }
    if (!o) { alt.append(n); continue; }
    if (!o.isEqualNode(n)) {
      if (n.nodeType !== 1) o.data = n.data;
      else {
        for (const { name } of [...o.attributes]) if (!n.hasAttribute(name) && !(name === 'open' && o.nodeName === 'DETAILS')) o.removeAttribute(name);
        for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value && !(name === 'open' && o.nodeName === 'DETAILS')) o.setAttribute(name, value);
        gleiche(o, n);
      }
    }
    if (o.type === 'checkbox') o.checked = n.checked;
    o = o.nextSibling;
  }
  weg(null);
}
function male(el, html) {
  if (gemalt.get(el) === html) return; gemalt.set(el, html);
  const x = document.createElement('template'); x.innerHTML = html; gleiche(el, x.content);
}
// Ändert sich etwas oberhalb von dem, was gerade zu sehen ist, bleibt trotzdem alles an seinem Platz: Das erste, was sich antippen lässt (Anker), behält seine Höhe.
let bereich = '';
const hoehe = x => x.getBoundingClientRect().top, rolle = d => { if (Math.abs(d) >= 1) $('#main').scrollTop += d; }; // Nur wenn nötig, sonst bliebe die Seite mitten im Rollen stehen
const anker = () => { const m = $('#main'), rand = hoehe(m); return m.scrollTop > 0 && [...m.querySelectorAll('[data-act][data-v]')].find(x => x.offsetParent && hoehe(x) >= rand) || null; };
function halteStelle(f) {
  const m = $('#main'), y = m.scrollTop, jetzt = U.tab + U.monat + U.mo, e = jetzt === bereich ? anker() : null, vorher = e && hoehe(e); bereich = jetzt;
  f(); if (e) rolle(e.isConnected ? hoehe(e) - vorher : y - m.scrollTop);
}
const zeichne = () => halteStelle(zeichneAlles);
function zeichneAlles() {
  const z = antwort().length + D.vor.filter(p => kommNeu(p.id)).length;
  male($('#tabs'), TABS.map(([k, t, b]) => `<button data-act="tab" data-v="${k}"${U.tab === k ? ' aria-current="page"' : ''}>${ic(b)}${t}${k === 'vorschlaege' && z ? `<span class="zahl" aria-label="${z} neu">${z}</span>` : ''}</button>`).join(''));
  male($('#main'), !bereit ? `<p class="leer">${esc(stand || 'Der Kalender wird geladen …')}</p>` : (stand ? `<p class="leer">${esc(stand)}</p>` : '') + { kalender: vKalender, dich: vDich, ferien: vFerien, vorschlaege: vVorschlaege, hilfe: vHilfe }[U.tab]());
  leiste(); zeigeFrage();
}
let hakt = false;
function leiste() {
  const b = $('#bar'), n = anzahl(), w = bereit && U.tab === 'ferien' && U.wahl.length; b.hidden = !bereit || (!w && !U.probe && !n && (einig() || !W.re)); if (b.hidden) return;
  if (w) return male(b, namen());
  if (U.probe) return male(b, '<div><p role="status"><b>Nur zum Anschauen</b><br>Euer Plan bleibt, wie er ist</p><button class="btn" data-act="probeweg">Beenden</button></div>');
  male(b, `<div><p role="status"><b>Dein Wunschplan</b><br>${n ? zahl(n, 'Änderung', 'Änderungen') : 'So wie im Entwurf'}, ${!U.w ? 'gespeichert' : hakt ? 'noch nicht gespeichert' : 'wird gespeichert'}</p>${U.zurueck.length ? `<button class="btn rueck" data-act="rueck">${ic('rueck')}Rückgängig</button>` : ''}<button class="btn voll" data-act="schicken">Ansehen und schicken</button></div>`);
}
// Beim Auf- und Zuklappen bleibt die angetippte Stelle, wo sie ist. Danach rückt das Aufgeklappte ins Bild.
const ruhig = matchMedia('(prefers-reduced-motion:reduce)');
function fest(sel, f, nurHalten) {
  const m = $('#main'), oben = () => m.querySelector(sel)?.getBoundingClientRect().top, vorher = oben(); f();
  if (vorher != null && oben() != null) rolle(oben() - vorher);
  const k = $('#karte'); if (!k || nurHalten) return;
  const rand = m.getBoundingClientRect(), zuviel = k.getBoundingClientRect().bottom + 10 - rand.bottom, platz = (oben() ?? k.getBoundingClientRect().top) - rand.top - 6;
  if (zuviel > 0 && platz > 0) m.scrollBy({ top: Math.min(zuviel, platz), behavior: ruhig.matches ? 'auto' : 'smooth' });
  k.classList.add('frisch');
}

// Oben steht immer genau ein Satz: Was ist los, und was kann ich tun?
function hinweis() {
  if (U.probe) return vorschau();
  const an = esc(du()), h = P.today(), st = gilt.start(), los = st > h ? ` Los geht es am ${P.datum(st)}.` : '', kn = (akt, t, v = '') => `<button class="btn voll" data-act="${akt}" data-v="${v}">${t}</button>`;
  if (!D.basis.length) return '';
  if (/^https:\/\/[a-z0-9.-]+\//i.test(cfg.umgezogen)) return `<div class="hinweis"><div><p><b>Der Kalender ist umgezogen.</b> Was du hier änderst, sieht ${an} nicht.</p><a class="btn voll" href="${esc(cfg.umgezogen)}" target="_blank" rel="noopener">Zum neuen Kalender</a></div></div>`;
  if (heim && ich === 'a' && !heim.geraete().some(g => g.person === 'b')) return `<div class="hinweis"><div><p><b>${an} ist noch nicht dabei.</b></p>${kn('einladen', 'Einladen', 'b')}</div></div>`;
  if (antwort().length) return `<div class="hinweis"><div><p><b>${an} hat dir etwas vorgeschlagen.</b></p>${kn('tab', 'Ansehen', 'vorschlaege')}</div></div>`;
  if (einig()) return `<div class="hinweis ja"><div><p>${ic('haken')}Dieser Plan ist abgemacht.</p></div></div>`;
  return `<div class="hinweis"><div><p><b>Das ist ein Entwurf.</b> ${meine().length ? `Dein Vorschlag liegt bei ${an}.` : `Noch ist nichts abgemacht.${los}`}</p>${meine().length || anzahl() || W.re ? '' : kn('schicken', 'Passt für mich')}</div></div>`;
}

/* ---------- Kalender ---------- */
function vKalender() {
  const h = P.today(), st = meiner.start();
  if (!st) return '<p class="leer">Noch kein Plan. Der Grundplan fehlt noch.</p>';
  if (!U.gewaehlt) U.monat = (st > h ? st : h).slice(0, 7); // bis jemand blättert, steht der erste Monat mit Plan da
  return `${hinweis()}<div class="inh schmal">${monat()}<div class="unten">${U.probe ? `<button class="btn voll" data-act="probeja">Als Wunsch übernehmen</button><p class="mut">An ${esc(du())} geht erst etwas, wenn du es schickst.</p>` : '<button class="btn" data-act="takte">Takte durchspielen</button>'}</div></div>`;
}
function monat() {
  const [y, m] = U.monat.split('-').map(Number), eins = `${U.monat}-01`, letzter = P.iso(Date.UTC(y, m, 0)), h = P.today(), t = U.tage, drin = s => s >= eins && s <= letzter, wochen = [];
  for (let mo = P.monday(eins); mo <= letzter; mo = P.add(mo, 7)) wochen.push(mo);
  const zelle = s => {
    if (!drin(s)) return '<span></span>';
    const d = tag(s), kl = kloetze(d), davor = kl.length > 1 && d.n !== 'z' ? kl[0].w : '', n = notizen(s).length, f = fremd(s, s).length, offen = d.offen && d.n !== 'offen', an = t && t.von <= s && s <= t.bis, [fest] = anlass(s);
    const was = `${P.lang(s)}: ${d.n === 'z' ? 'Abends zusammen' : d.n === 'offen' ? 'Noch offen' : d.n ? 'Abends bei ' + wer(d.n) : d.c === 'z' ? 'Zusammen' : 'Nicht geplant'}${U.probe && (d.stn || d.stc) ? ', anders als jetzt' : d.stn === 'neu' || d.stc === 'neu' ? ', dein Wunsch' : d.stn || d.stc ? ', dein Vorschlag' : ''}${davor ? `, davor ${davor === 'z' ? 'mit beiden' : 'bei ' + wer(davor)}` : ''}${fest ? ', ' + fest.name : ''}${d.ft ? ', ' + d.ft : ''}${d.ferien ? ', ' + d.ferien.name : ''}${offen ? ', Betreuung noch offen' : ''}${f ? `, Vorschlag von ${du()}` : ''}${n ? ', Notiz' : ''}`;
    return `<button class="tag${d.ferien ? ' fe' : ''}${d.ft ? ' ft' : ''}${d.ft || P.dow(s) === 6 ? ' rot' : ''}${an ? ' an' : ''}${s === h ? ' jetzt' : ''}" data-act="tag" data-v="${s}" aria-expanded="${!!an}" aria-label="${esc(was)}"><span class="nr">${+s.slice(8)}</span>${f ? ic('brief') : offen ? ic('frage') : fest ? ic(fest.art === 'einschulung' ? 'ranzen' : 'torte') : n ? ic('notiz') : ''}${kl.map(k => bauklotz(k.art, k.w, k.text, k.st)).join('')}</button>`;
  };
  const alle = P.range(eins, letzter).map(tag), arten = alle.map(kloetze), dazu = [...ferien.filter(f => f.from <= letzter && f.to >= eins).map(f => `<button data-act="zuferien" data-v="${f.id}">${bildchen(f)}<span class="link">${esc(f.name)}</span></button>`), ...alle.flatMap(d => anlass(d.s)).map(x => `<p>${malbild(x.art)}<span>${P.vonBis(x.s, x.s)}: ${esc(x.name)}</span></p>`),
    alle.some(d => d.ft) ? `<p><i class="ft"></i><span>${alle.filter(d => d.ft).map(d => `<span class="ganz">${P.vonBis(d.s, d.s)}: ${esc(d.ft)}</span>`).join(', ')}</span></p>` : '', ...['oa', 'ob'].filter(w => alle.some(d => d.n === w || d.c === w)).map(w => `<p><i class="${w}"></i>Tage bei ${esc(wer(w))} zählen für ${esc(nm(P.fuer(w)))}</p>`),
    alle.some(d => d.n && d.n !== 'offen') ? `<p>${ic('mond')}Hier schläft ${esc(kind())}</p>` : '', arten.some(l => l.length > 1) ? '<p><i class="zwei"></i>Zwei Namen: Erst oben, dann unten</p>' : '', alle.some(d => d.n === 'z') ? `<p><b>?</b>Wo ${esc(kind())} schläft, entscheiden beide spontan</p>` : '', alle.some(d => d.n === 'offen') ? '<p><i></i>Noch offen: Plant diese Tage zusammen</p>' : '',
    alle.some(d => d.stn || d.stc) ? `<p><i class="${ich} neu"></i>Gestrichelt: ${U.probe ? 'Anders als in eurem Plan' : 'Noch nicht abgemacht'}</p>` : '', alle.some(d => d.offen && d.n !== 'offen') ? `<p>${ic('frage')}Betreuung am Tag noch offen</p>` : '', alle.some(d => fremd(d.s, d.s).length) ? `<p>${ic('brief')}Vorschlag von ${esc(du())}</p>` : '', alle.some(d => notizen(d.s).length) ? `<p>${ic('notiz')}Notiz</p>` : ''].filter(Boolean);
  return `<div class="kopf"><button class="btn rund" data-act="monat" data-v="-1" aria-label="Voriger Monat">${ic('zurueck')}</button><div><h2>${P.MON[m - 1]} ${y}</h2><button class="heute" data-act="heute"><span class="btn">Heute</span></button></div><button class="btn rund" data-act="monat" data-v="1" aria-label="Nächster Monat">${ic('vor')}</button></div>
  <div class="kal"><div class="wt">${P.WT.map(w => `<span>${w}</span>`).join('')}</div>${wochen.map(mo => `<div class="wo">${P.range(mo, P.add(mo, 6)).map(zelle).join('')}</div>${t && drin(t.bis) && P.monday(t.bis) === mo ? tagkarte() : ''}`).join('')}</div>
  ${dazu.length ? `<div class="dazu">${dazu.join('')}</div>` : ''}${t ? '' : `<p class="tipp">Tippe auf einen Tag, wenn du mehr sehen${U.probe ? '' : ' oder etwas ändern'} möchtest.</p>`}`;
}
/* Ein Tag als Bauklötze: Unten mit Mond, wo das Kind schläft. Ist es vorher bei jemand anderem, steht das darüber. Dabei zählt der Reihe nach:
   beide zusammen, die Oma, wenn sie nur am Tag da ist, sonst bei wem es aufwacht, die Person am Tag. An gemeinsamen Tagen ist der Schlafplatz noch offen. */
function kloetze(d) {
  const zus = d.n === 'z', oben = (w, text, st) => [{ art: 'morgens', w, text, st }];
  if (!d.n) return d.c === 'z' ? oben('z', 'Beide', d.stc) : []; // vor dem Beginn des Plans
  const vorher = zus || d.c === 'z' ? oben('z', 'Beide', d.stc || (zus ? d.stn : '')) : P.oma(d.c) && d.c !== d.n ? oben(d.c, kurzname(d.c), d.stc)
    : EINER(d.m) && d.m !== d.n ? oben(d.m, kurzname(d.m), tag(P.add(d.s, -1)).stn) : EINER(d.c) && d.c !== d.n ? oben(d.c, kurzname(d.c), d.stc) : [];
  return [...vorher, { art: 'nachts', w: d.n, text: zus ? '?' : d.n === 'offen' ? 'offen' : kurzname(d.n), st: d.stn }];
}
const EINER = w => PERS.includes(w) || P.oma(w); // genau eine Person, nicht beide zusammen
const bauklotz = (art, w, text, st = '') => `<span class="bd ${art} ${farbe(w)} ${st}${text.length > 5 ? ' eng' : ''}">${art === 'nachts' && w !== 'offen' ? ic('mond') : ''}<span>${esc(text)}</span></span>`;

// Knöpfe zur Auswahl: Der gewählte trägt einen Haken.
const klotz = (akt, w, t, an, art = farbe(w)) => `<button class="kz ${art}" data-act="${akt}" data-v="${w}" aria-pressed="${an}">${an ? ic('haken') : ''}${esc(t)}</button>`;
const kartenkopf = t => `<div class="ko"><h3>${esc(t)}</h3><button class="btn rund" data-act="zuklappen" aria-label="Zuklappen">${ic('zu')}</button></div>`;
const vorschlagHier = (von, bis) => fremd(von, bis).length ? `<p class="lage"><b>${esc(du())} schlägt hier etwas vor.</b> <button class="link" data-act="tab" data-v="vorschlaege">Ansehen</button></p>` : '';
function tagzeilen(d) { // Der Tag in Worten: morgens, nachmittags, nachts
  const k = kind(), schule = d.c === 'g' || d.ort === 'schule', [br, ab] = cfg.zeiten[schule ? 'schule' : 'kita'], frei = d.n === 'offen', wohin = d.c === 'g' ? 'in den Ganztag' : schule ? 'in die Schule' : 'in die Kita', z = [];
  const bringen = ['ranzen', EINER(d.m) ? `${wer(d.m)} bringt ${k} um ${br} Uhr ${wohin}.` : `Um ${br} Uhr geht es ${wohin}.`], trotzdem = d.art === 'betreuung' && P.schultag(d); // Urlaub an einem Schultag
  if (!d.n && !d.c) return [['frage', 'Hier ist noch nichts geplant.']];
  if (frei && !d.c && d.art !== 'normal') return [['frage', 'Hier ist noch nichts vergeben. Plant diesen Tag zusammen.']];
  if (d.n === 'z' || d.c === 'z') z.push(...(trotzdem ? [bringen] : []), ['haus', `${trotzdem ? `Danach ist ${k}` : `${k} ist`} mit ${beide()} zusammen.`]);
  else if (d.art === 'normal' || d.c === 'g') z.push(bringen, ['haus', frei ? `Wer ${k} um ${ab} Uhr abholt, ist noch offen.` : `${wer(d.n)} holt ${k} um ${ab} Uhr ab.`]);
  else if (d.art === 'frei') z.push(['sonne', d.m === d.n || !EINER(d.m) ? `${k} ist bei ${wer(d.n)}.` : `${k} wechselt von ${wer(d.m)} zu ${wer(d.n)}.`]);
  else if (!d.c) z.push(['frage', `Am Tag noch offen: Wer passt auf ${k} auf?`]);
  else if (P.person(d.c)) z.push(...(trotzdem ? [bringen] : EINER(d.m) && d.m !== d.c ? [['haus', `${wer(d.m)} bringt ${k} morgens zu ${nm(d.c)}.`]] : []), ['sonne', `${nm(d.c)} hat ${cfg.arbeitstage[d.c].includes(P.dow(d.s)) ? 'Urlaub' : 'frei'} und ist bei ${k}.`]);
  else z.push(...(EINER(d.m) && d.m !== d.c ? [['haus', P.oma(d.m) ? `Morgens geht es für ${k} von ${wer(d.m)} zu ${wer(d.c)}.` : `${nm(d.m)} bringt ${k} morgens zu ${wer(d.c)}.`]] : []), ['sonne', `${wer(d.c)} passt auf ${k} auf.`]);
  return [...z, ...(d.n ? [['mond', d.n === 'z' ? `Wo ${k} schläft, entscheiden beide spontan.` : frei ? `Wo ${k} schläft, ist noch offen.` : `${k} schläft bei ${wer(d.n)}.`]] : [])];
}
function tagkarte() {
  const t = U.tage, tage = P.range(t.von, t.bis).map(tag), ein = tage.length === 1, d = tage[0], h = P.today(), neu = tage.some(x => x.stn === 'neu' || x.stc === 'neu'), vor = !neu && tage.some(x => x.stn || x.stc);
  const name = ein ? `${t.von === h ? 'Heute, ' : ''}${P.lang(t.von)}` : `${P.vonBis(t.von, t.bis)}`, rahmen = i => `<div id="karte">${i}</div>`, worte = ein ? `${besonderes(d).map(([x, dazu]) => `<p class="besonders"><b>${esc(x)}</b>${dazu ? ' ' + esc(dazu) : ''}</p>`).join('')}<ul class="zt">${tagzeilen(d).map(([b, s]) => `<li>${ic(b)}<span>${esc(s)}</span></li>`).join('')}</ul>` : '';
  if (t.mehr) return rahmen(`${kartenkopf('Mehrere Tage ändern')}<p>Tippe jetzt im Kalender auf den letzten Tag. Der erste ist ${esc(P.lang(t.von))}.</p>`);
  const n = new Set(tage.map(x => x.n)), jetzt = n.size === 1 ? [...n][0] || (tage.every(x => x.c === 'z') ? 'z' : '') : '', nurTag = !tage.some(x => x.stn), pflege = tage.filter(x => x.grund && x.art !== 'frei'), c = new Set(pflege.map(x => x.c)), offen = pflege.some(x => !x.c && x.n !== 'offen');
  const kita = tage.filter(x => x.ort === 'kita' && x.art !== 'frei' && !x.grund), ganz = tage.every(x => x.n === 'offen' || (P.bei(x.c) ? x.c === x.n : x.art === 'frei')), ohne = kita.length && kita.every(x => P.person(x.c) && x.c === x.n);
  if (U.probe) return rahmen(`${kartenkopf(name)}${ein ? worte : `<p>${esc(kind())} wäre hier bei: <b>${esc(tagwort(meiner, t.von, t.bis))}</b></p>`}${neu || vor ? `<p class="lage">In eurem Plan: ${esc(tagwort(unter, t.von, t.bis, nurTag))}</p>` : ''}`);
  const lage = neu || vor ? `${neu ? '<b>Dein Wunsch.</b>' : `<b>Dein Vorschlag liegt bei ${esc(du())}.</b>`} ${statt()}: ${esc(tagwort(gilt, t.von, t.bis, nurTag))}` : jetzt === 'offen' ? '' : einig() ? `${ic('haken')}<b>Abgemacht</b>` : 'Entwurf, noch nicht abgemacht';
  return rahmen(`${kartenkopf(name)}${ein ? worte : `<p>${zahl(tage.length, 'Tag', 'Tage')}. ${jetzt === 'offen' ? 'Hier ist noch nichts vergeben. Plant diese Tage zusammen.' : `${esc(kind())} ist hier bei: <b>${esc(tagwort(meiner, t.von, t.bis))}</b>`}</p>`}
  ${ein ? notizen(t.von).map(n => `<div class="notiz">${n.zeit ? `<b>${esc(n.zeit)} Uhr:</b> ` : ''}${esc(n.text)}<small><span>${esc(nm(n.by))}, ${zeit(n.at)}</span>${n.by === ich ? `<button class="link" data-act="notizweg" data-v="${esc(n.id)}">Löschen</button>` : ''}</small></div>`).join('') : ''}
  ${lage && `<p class="lage">${lage}${neu ? ' <button class="link" data-act="zuruecknehmen">Zurücknehmen</button>' : ''}</p>`}${vorschlagHier(t.von, t.bis)}
  ${offen ? amTag(pflege, c, true) : ''}
  <p class="frage">Bei wem soll ${esc(kind())} sein?</p><div class="wahl drei">${DREI.map(p => klotz('gib', p, wer(p), p === jetzt)).join('')}</div>
  <p class="mut" style="margin-top:8px;font-size:16px">${ganz ? 'Das gilt für den ganzen Tag und die Nacht.' : ein && d.art === 'frei' ? 'Das gilt ab hier und für die Nacht.' : 'Das gilt ab dem Abholen, für die Nacht und das Bringen am nächsten Morgen.'}</p>
  ${!ein && kita.length ? `<label class="haken"><input type="checkbox" data-act="ohnekita"${ohne ? ' checked' : ''}${P.person(jetzt) ? '' : ' disabled'}><span>Urlaub: ${esc(kind())} geht an diesen Tagen nicht in die Kita</span></label>` : ''}
  ${pflege.length && !offen ? amTag(pflege, c, false) : ''}
  ${ein ? `<div class="reihe" style="margin-top:14px"><button class="btn" data-act="mehrere">Mehrere Tage</button><button class="btn" data-act="notiz">Notiz schreiben</button></div>` : ''}`);
}
// Tage ohne Kita und Schule brauchen auch am Tag jemanden.
const amTag = (pflege, c, auf) => `<details id="amtag"${auf ? ' open' : ''}><summary>Wer passt am Tag auf?</summary><div class="wahl">${[...(pflege.some(x => x.ort !== 'kita') ? ['g'] : []), 'a', 'b', 'oa', 'ob', ''].map(w => klotz('amtag', w, wer(w), c.size === 1 && c.has(w))).join('')}</div></details>`;

/* ---------- Takte durchspielen ----------
   Erst im Kleinen: Eine Spielfigur wandert vier Wochen lang zwischen zwei Häusern hin und her, Tag für Tag oder von selbst. Dann im echten Kalender: Dort bleiben Ferien, Feiertage und einzelne Tage, wie sie sind.
   Beides ändert nichts am Plan und wird nirgends gespeichert. s.pat = der Takt, s.tag = der Tag, an dem die Figur gerade steht (0 bis 27), s.spielt = läuft von selbst */
const taktwort = pat => { const t = P.takt(pat); return `${t.wechsel} Wechsel in zwei Wochen, höchstens ${zahl(t.laengste, 'Nacht', 'Nächte')} am Stück`; };
const taktname = pat => { const m = P.MUSTER[P.modell(pat)]; return m ? `„${m.kurz}“` : ''; };
const vorschau = () => { const m = P.MUSTER[P.modell(U.probe)]; return `<div class="hinweis nur"><div><p><b>${m ? `${m.kurz}: ${m.name}` : 'Selbst zusammengestellt'}</b><br>${taktwort(U.probe)}.</p></div><div class="reihe"><button class="btn" data-act="takte">Andere Takte</button><button class="btn" data-act="probetausch">Personen tauschen</button></div></div>`; };
const vier = pat => pat.repeat(28 / pat.length); // vier Wochen, damit sich auch Takte mit zwei und mit vier Wochen vergleichen lassen
// Ein Takt in der Fassung, die zu uns passt: So wie im Plan, so wie im eigenen Wunsch, sonst so nah wie möglich am jetzigen Plan
const taktFuer = k => { const jetzt = gang(gilt); return k === P.modell(jetzt) ? jetzt : W.r && k === P.modell(W.r.pat) ? W.r.pat : P.passend(P.MUSTER[k].pat, jetzt); };
const persoenlich = satz => satz.replace(/\b(Das|dem) Kind\b/g, kind());
const reihum = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0];
// Welche Wochentage sind immer gleich? Zum Beispiel: Montag und Dienstag bei Eva, Mittwoch bis Freitag bei Tom
const festeTage = fest => [...new Set(fest.filter(Boolean))].map(p => {
  const l = []; fest.forEach((x, i) => { if (x !== p) return; if (l.length && l.at(-1).at(-1) === i - 1) l.at(-1).push(i); else l.push([i]); });
  return `${reihum(l.flatMap(t => t.length > 2 ? [`${P.WTL[t[0]]} bis ${P.WTL[t.at(-1)]}`] : t.map(i => P.WTL[i])))} bei ${nm(p)}`;
}).join(', ');
const wochenenden = ({ we, geteilt, direkt, wechsel }) => we === 'geteilt'
  ? `${geteilt === 1 ? 'Jedes Wochenende' : geteilt === .5 ? 'Jedes zweite Wochenende' : 'Manches Wochenende'} ist geteilt. ${direkt === wechsel ? 'Ihr übergebt immer direkt' : `${geteilt === 1 ? 'Am Wochenende' : 'Dann'} übergebt ihr direkt`}, ohne Kita oder Schule dazwischen.`
  : `${PERS.includes(we) ? `Jedes Wochenende ist bei ${nm(we)}.` : `Die Wochenenden bleiben am Stück${{ wechsel: ' und wechseln sich ab', paar: ', immer zwei nacheinander bei derselben Person', gemischt: ', manchmal mehrere nacheinander bei derselben Person' }[we]}.`} Ihr übergebt über Kita oder Schule.`;
// Die Häuser sind dieselben wie ganz oben auf der Seite, die Figur ist aus Holz wie die Bauklötze. Wo sie schläft, geht der Mond auf.
const hausbild = (x, h, h2) => `<g transform="translate(${x} 12.400) scale(1.950)"><path d="M8 22h24v26H8z" fill="${h}"/><path d="M27 22h5v26h-5z" fill="${h2}"/><path d="M3 24 20 7l17 17z" fill="#d6336c"/><path d="M15 48V36a4 4 0 0 1 8 0v12z" fill="#33254a"/><circle cx="19.500" cy="18" r="2.600" fill="#fff"/></g>`;
const FIGUR = '<path d="M-19-27h9v17h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z" fill="#69c08f"/><path d="M-14-2q0-4 1.500-9l4-17h17l4 17q1.500 5 1.500 9-14 6-28 0z" fill="#cfb5f7"/><path d="M8.500-28l4 17q1.500 5 1.500 9-4 1.700-8 2.400Q7-14 4-28z" fill="#a688de"/><circle cy="-38" r="12.500" fill="#f4cda5"/><path d="M-12.500-40a12.500 12.500 0 0 1 25 0z" fill="#d6336c"/><circle cy="-54" r="3.500" fill="#fff" stroke="#d6336c" stroke-width="2"/><g fill="#33254a"><circle cx="-4.500" cy="-35.500" r="1.500"/><circle cx="4.500" cy="-35.500" r="1.500"/></g><path d="M-4-31q4 3.500 8 0" fill="none" stroke="#33254a" stroke-width="1.800" stroke-linecap="round"/>';
const buehne = (s, x) => `<div class="buehne ${x.p}"><svg viewBox="0 0 360 128" aria-hidden="true">${[30, 300].map((x, i) => `<g class="himmel ueber-${PERS[i]}"><g transform="translate(${x} 3)">${ZEICHEN.mond}</g></g>`).join('')}<path d="M0 104q92-7 184-2t176-1v27H0z" fill="#8fd672"/><path d="M92 113h176" stroke="#5fb04a" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 9"/>${hausbild(6, '#6ec3f4', '#3e9fdb')}${hausbild(276, '#ffcf4d', '#e9a81c')}<text x="45" y="122">${esc(nm('a'))}</text><text x="315" y="122">${esc(nm('b'))}</text><g class="figur"><g transform="translate(108 117)"><g class="huepf"><g class="dreh">${FIGUR}</g></g></g></g></svg><p>${!x.bisher ? 'Noch kein Wechsel' : s.tag < 27 ? `Bisher ${x.bisher} Wechsel` : `${x.bisher} Wechsel in vier Wochen`}</p></div>`;
function spieltag(s, x) { // Was ist an diesem Tag?
  const k = kind(), jetzt = nm(x.p), vorher = nm(andere(x.p));
  return [!x.wechsel ? `${k} ist bei ${jetzt}.` : s.tag % 7 > 4 ? `${vorher} übergibt ${k} heute direkt an ${jetzt}.` : `${vorher} bringt ${k} morgens in die ${orte()[0] === 'kita' ? 'Kita' : 'Schule'}, ${jetzt} holt ${k} ab.`, `${x.von > 1 ? `Nacht ${x.nacht} von ${x.von}` : 'Nur diese Nacht'} bei ${jetzt}`];
}
function sSpiel(s) {
  const jetzt = gang(gilt), k = P.modell(s.pat), m = P.MUSTER[k], eins = P.modell(jetzt), wunsch = W.r ? P.modell(W.r.pat) : '', unser = vier(s.pat) === vier(jetzt), da = unser ? 'So ist euer Plan' : W.r && vier(s.pat) === vier(W.r.pat) ? 'Dein Wunsch' : '';
  const x = P.nacht(s.pat, s.tag), t = P.merkmale(s.pat), feste = festeTage(t.fest), [satz, nacht] = spieltag(s, x), z = (bild, text) => `<li${bild === 'haken' ? ' class="gut"' : ''}>${ic(bild)}<span>${esc(text)}</span></li>`, rund = (v, bild, wort, aus) => `<button class="btn rund" data-act="schritt" data-v="${v}" aria-label="${wort}"${aus ? ' disabled' : ''}>${ic(bild)}</button>`;
  return ['Takte durchspielen', `<p>Ausprobieren ändert nichts an eurem Plan.</p>
  <div class="takte">${Object.entries(P.MUSTER).map(([v, { kurz }]) => `<button data-act="takt" data-v="${v}" aria-pressed="${v === k}"${v === eins ? ` aria-label="${kurz}, so ist euer Plan"` : v === wunsch ? ` class="wunsch" aria-label="${kurz}, dein Wunsch"` : ''}>${v === eins ? ic('haken') : ''}<span>${kurz}</span></button>`).join('')}</div>
  <p class="heisst">${da ? `<span class="da">${ic('haken')}${da}</span> ` : ''}${m ? m.name : 'Selbst zusammengestellt'}</p>
  ${buehne(s, x)}
  <div class="steuer">${rund(-1, 'zurueck', 'Einen Tag zurück', !s.tag)}<button class="btn voll" data-act="spiel">${ic(s.spielt ? 'halt' : s.tag > 26 ? 'neu' : 'spiel')}${s.spielt ? 'Anhalten' : s.tag > 26 ? 'Noch einmal' : s.tag ? 'Weiter' : 'Abspielen'}</button>${rund(1, 'vor', 'Einen Tag weiter', s.tag > 26)}</div>
  <div class="tagwort" aria-live="${s.spielt ? 'off' : 'polite'}"><p><b>${P.WTL[s.tag % 7]}, Woche ${Math.floor(s.tag / 7) + 1}</b></p><p>${esc(satz)}</p><p class="mut">${esc(nacht)}</p></div>
  ${muster(vier(s.pat), 'spieltag', s.tag)}
  <div class="reihe zwei"><button class="btn" data-act="spieltausch">Personen tauschen</button><button class="btn" data-act="spaeter"${m?.tage ? ' disabled' : ''}>Einen Tag später wechseln</button></div>
  <ul class="zt">${z('neu', `${taktwort(s.pat)}.`)}${z('kalender', feste ? `Immer gleich: ${feste}.` : 'Kein Wochentag ist fest.')}${z('sonne', wochenenden(t))}${m ? z('haken', persoenlich(m.gut)) + z('frage', persoenlich(m.denk)) : ''}</ul>
  <p class="mut">${unser ? '' : `Zum Vergleich euer Plan${eins ? `, ${P.MUSTER[eins].kurz}` : ''}: ${taktwort(jetzt)}. `}Als Faustregel gilt: Je jünger das Kind, desto kürzer die Abstände.</p>`,
    `<button class="btn" data-act="rhythmus">Selbst zusammenstellen</button><button class="btn voll" data-act="probe"${unser ? ' disabled' : ''}>Im Kalender ansehen</button>`];
}
let uhr = 0;
function laufe() { // Jeden Tag ein Stück weiter, bis jemand anhält, das Fenster schließt oder vier Wochen um sind
  clearTimeout(uhr); const s = U.sheet; if (!s?.spielt) return;
  uhr = setTimeout(() => { if (U.sheet !== s || !s.spielt) return; s.spielt = ++s.tag < 27; zeichneSheet(); laufe(); }, 800);
}
const spiele = (f, weiter) => { const s = U.sheet; if (!weiter) s.spielt = false; f(s); zeichneSheet(); laufe(); }; // weiter = Läuft die Figur gerade, läuft sie weiter

/* ---------- Für dich: Kind und Arbeit ----------
   Jede Person sieht hier nur ihren eigenen Alltag. Er rechnet mit demselben Plan wie der Kalender: Ändert sich der, ändert sich hier alles mit.
   Ohne Arbeitszeiten steht hier, wann sie bringt und abholt. Wer mag, trägt seine Zeiten ein. Bei manchen hat Claude das getan, dann ändert sie auch nur Claude. */
const WORTE = { 'Büro': { wort: 'Büro', zeiten: 'Bürozeiten', stunden: 'Bürostunden', da: 'Im Büro', weg: 'Nicht im Büro', von: 'Vom Büro' }, 'Arbeit': { wort: 'Arbeit', zeiten: 'Arbeitszeiten', stunden: 'Arbeitsstunden', da: 'Bei der Arbeit', weg: 'Nicht bei der Arbeit', von: 'Von der Arbeit' } };
const begriffe = () => WORTE[D.arbeit?.wort] || WORTE.Arbeit, selbst = () => !D.arbeit || !!D.arbeit.selbst, meineOma = () => 'o' + ich;
const planAb = () => [P.today(), meiner.start()].sort()[1], dichAb = () => U.mo || P.monday(planAb()), dienst = s => { const d = meiner.day(s); return { d, ...P.dienst(d, ich, D.arbeit, cfg) }; };
const dieWoche = mo => P.range(mo, P.add(mo, 6)).map(dienst), std = l => P.stunden(l.reduce((n, x) => n + x.minuten, 0)), glatt = t => t.replace(/:00$/, ''), hausName = o => o === 'kita' ? 'die Kita' : 'die Schule', fremdeHand = o => o !== 'kita' && o !== 'schule';
// Wofür ist dieser Urlaubstag? Ferien, Schließtag, sonst die Überschrift aus dem Grundplan
const wofuer = s => { const d = meiner.day(s), t = anlass(s)[0]?.name || (d.ferien ? d.ferien.name.replace(/ \d{4}.*/, '') : d.grund || nachNr(D.basis).filter(x => x.d && x.d[s]).at(-1)?.title); return t ? ', ' + t : ''; };
function vDich() {
  if (!meiner.start()) return '<p class="leer">Noch kein Plan. Der Grundplan fehlt noch.</p>';
  const mo = dichAb(), so = P.add(mo, 6), l = dieWoche(mo), h = P.today(), w = begriffe(), hat = !!D.arbeit, zus = [...new Set(l.filter(x => x.d.ferien && x.d.art !== 'frei').map(x => x.d.ferien.name))].join(', '), kn = (akt, t, art = '') => `<button class="btn ${art}" data-act="${akt}">${t}</button>`;
  const zu = [...new Set(l.filter(x => x.holt?.zu).map(x => `${esc(x.holt.zu)} Uhr macht ${hausName(x.ort)} zu`))], jahre = [0, 1, 2, 3].map(i => +planAb().slice(0, 4) + i).map(y => [y, P.urlaube(meiner, ich, cfg, `${y}-01-01`, `${y}-12-31`)]).filter(([, u]) => u.length);
  return `${veraltet()}<div class="inh dich"><div>${naechstes()}
  <div class="kopf"><button class="btn rund" data-act="mo" data-v="-1" aria-label="Vorige Woche">${ic('zurueck')}</button><h2>${P.vonBis(mo, so, mo.slice(0, 7) !== so.slice(0, 7))} ${so.slice(0, 4)}</h2><button class="btn rund" data-act="mo" data-v="1" aria-label="Nächste Woche">${ic('vor')}</button></div>${zus ? `<p class="mut mitte">${esc(zus)}</p>` : ''}
  <div class="uhren" aria-hidden="true">${[8, 10, 12, 14, 16, 18].map(u => `<span style="left:${aufBahn(u * 60)}%">${u}</span>`).join('')}</div>
  <ol class="bahnen">${l.map(bahn).join('')}</ol>
  ${zu.length ? `<p class="legende"><i class="zu"></i>Um ${zu.join(', um ')}</p>` : ''}${hat ? `<p class="summe">${w.wort} in dieser Woche: <b>${glatt(std(l))} Stunden</b></p>` : ''}${U.mo && U.mo !== P.monday(planAb()) ? `<div class="mitte"><button class="btn" data-act="mo">${meiner.start() <= h ? 'Zurück zu heute' : 'Zurück zum Anfang'}</button></div>` : ''}
  ${hat ? `<div class="knoepfe">${selbst() ? kn('arbeit', 'Arbeitszeiten ändern') : ''}${kn('datei', `${w.zeiten} für Outlook`)}</div>` : `<div class="tipp"><p>Wann arbeitest du? Trag es ein, dann siehst du hier gleich, ob Bringen und Abholen dazu passen.</p>${kn('arbeit', 'Arbeitszeiten eintragen', 'voll')}</div>`}</div>
  ${selbst() ? `<details id="jahr"><summary><h2>Das ganze Jahr</h2></summary>${dasJahr(mo)}</details>` : `<section id="jahr"><h2>Das ganze Jahr</h2>${dasJahr(mo)}</section>`}
  <div class="rest">${jahre.length ? `<section id="urlaub"><h2>Dein Urlaub für ${esc(kind())}</h2><ul class="fakten">${jahre.map(([y, u]) => `<li><b>${y}</b><span>${u.map(x => `${P.vonBis(x.von, x.bis)}: ${zahl(x.tage, 'Tag', 'Tage')}${esc(wofuer(x.von))}`).join('<br>')}<br><span class="mut">Zusammen ${u.reduce((n, x) => n + x.tage, 0)} von ${cfg.urlaub[ich]} Tagen</span></span></li>`).join('')}</ul>${cfg.schuleAb ? '<p class="mut">Einzelne freie Tage der Schule kommen dazu, sobald sie feststehen.</p>' : ''}</section>` : ''}
  ${hat ? gerechnet() : ''}</div></div>`;
}
// Jede Woche ein Balken. Tage bei der eigenen Oma zählen mit und sind heller. Verglichen wird hier nichts.
function dasJahr(mo) {
  const erste = P.monday(planAb()), wochen = Array.from({ length: 53 }, (_, i) => P.add(erste, 7 * i)), k = esc(kind()), oma = meineOma(), von = planAb(), bis = P.add(von, 363), beiOma = P.range(von, bis).filter(s => { const d = meiner.day(s); return (P.bei(d.c) ? d.c : d.n) === oma; }).length;
  return `<p class="mut">Der Balken reicht vom Abholen bis zum Bringen: So lange ist ${k} bei dir.${beiOma ? ` Hell sind Tage bei ${esc(wer(oma))}.` : ''}${D.arbeit ? ` Rechts stehen deine ${begriffe().stunden}.` : ''} Gelb sind Ferien, U ist ein einzelner Urlaubstag. Tippe auf eine Woche, um sie genauer zu sehen.</p>
  <div class="wkopf" aria-hidden="true"><span>Woche ab</span><span class="tage7">${P.WT.map(w => `<span>${w}</span>`).join('')}</span><span>${D.arbeit ? begriffe().wort : ''}</span></div>
  ${wochen.map((w, i) => `${!i || w.slice(0, 4) !== wochen[i - 1].slice(0, 4) ? `<h3>${w.slice(0, 4)}</h3>` : ''}${wochenreihe(w, w === mo)}`).join('')}
  <p class="summe">Tage mit ${k} in diesen 12 Monaten: <b>${meiner.tage(von, bis)[ich]}</b>${beiOma ? `, davon ${beiOma} bei ${esc(wer(oma))}` : ''}</p>`;
}
// Was kommt als Nächstes auf mich zu? Ein, zwei Sätze.
function naechstes() {
  const h = P.today(), k = esc(kind()), x = P.aufenthalt(meiner, ich, planAb()); if (!x) return '';
  const wann = s => s === h ? 'Heute' : s === P.add(h, 1) ? 'Morgen' : `Am ${P.lang(s)},`, ins = o => fremdeHand(o) ? `zu ${esc(wer(o))}` : `in ${hausName(o)}`;
  const kommt = y => { const d = dienst(y.von); return y.n === 'z' ? `Vom ${P.vonBis(y.von, P.add(y.bis, -1))} seid ihr zusammen für ${k} da.` : d.holt ? `${wann(y.von)} holst du ${k} um ${d.holt.da} Uhr ab.` : `${wann(y.von)} kommt ${k} zu dir.`; };
  const geht = t => { const d = dienst(x.bis); return x.n === 'z' ? '' : d.bringt ? `${t} bringst du ${k} um ${d.bringt.da} Uhr ${ins(d.ort)}.` : d.art === 'frei' ? `${t} wechselt ${k} zu ${esc(wer(d.d.n))}.` : ''; };
  const danach = x.jetzt && x.bis === h && P.aufenthalt(meiner, ich, P.add(h, 1)), satz = danach ? [geht('Heute'), kommt(danach)] : x.jetzt && x.n !== 'z' ? [`${k} ist bis ${P.lang(x.bis)}, bei dir.`, geht('Dann')] : [kommt(x), x.n === 'z' ? '' : `${k} bleibt bis ${P.lang(x.bis)}, bei dir.`];
  const [eins, zwei = ''] = satz.filter(Boolean); return `<p class="naechst ${ich}"><b>${eins}</b> ${zwei}</p>`.replace(/(\d\.) /g, '$1\u00a0'); // Tag und Monat bleiben in einer Zeile
}
// Ein Tag als Bahn von 7 bis 19 Uhr: Kind, Fahrt, Büro, Fahrt, Puffer, Kind
const weg = o => D.arbeit?.wege?.[o === 'schule' ? 'schule' : 'kita'] || [10, 25]; // Minuten von zu Hause und von der Arbeit
const BAHN = [7 * 60, 19 * 60], aufBahn = m => (m - BAHN[0]) / (BAHN[1] - BAHN[0]) * 100;
function bahn(x) {
  const { d, art, ort, wach, schlaf, bringt, holt, buero } = x, k = esc(kind()), an = esc(du()), [von, bis] = BAHN, mitte = (von + bis) / 2, m = P.min, teile = [], worte = [], sagt = (t, seite = '') => worte.push(`<span class="${seite}">${t}</span>`);
  const teil = (kl, a, b, t = '') => { if (b > a) teile.push(`<b class="${kl}" style="left:${aufBahn(a)}%;width:${aufBahn(b) - aufBahn(a)}%">${t}</b>`); }, klotz = (kl, t, a = von, b = bis) => teil(kl, a, b, `<span>${t}</span>${schlaf && b === bis ? ic('mond') : ''}`);
  for (const x of anlass(d.s)) sagt(esc(x.name)); if (d.ft || d.grund && !d.ferien && !anlass(d.s).length) sagt(esc(d.ft || d.grund)); // Geburtstag, Feiertag oder Schließtag
  if (art !== 'buero' && P.schultag(d)) { if (bringt) sagt(`<b>${bringt.da}</b> bringen`); sagt('Vormittags Schule', 'rechts'); }
  if (art === 'buero') {
    if (bringt) { teil(ich, von, m(bringt.los)); teil('fahrt', m(bringt.los), m(buero ? buero[0] : bringt.da)); sagt(`<b>${bringt.da}</b> ${fremdeHand(ort) ? `zu ${esc(wer(ort))} ` : ''}bringen`); }
    const haus = { kita: 'Kita', schule: d.c === 'g' ? 'Ganztag' : 'Schule' }[ort] || esc(wer(ort)), zeiten = cfg.zeiten[ort === 'schule' ? 'schule' : 'kita'];
    if (buero) teil('buero', m(buero[0]), m(buero[1]), `<span>${begriffe().wort} </span>${esc(buero.join('–'))}`); else if (bringt || holt) teil('ruhig', m(zeiten[0]), holt ? m(holt.los) : m(zeiten[1]), haus); else teil('ruhig', von, bis, D.arbeit ? 'Frei' : `${k} ist bei ${esc(wer(d.n))}`);
    if (bringt && buero) { const dort = m(bringt.da) + weg(ort)[1]; if (m(buero[0]) < dort) sagt(`Zu früh: Erst um ${P.stunden(dort)} Uhr da`, 'rot'); }
    if (holt) {
      const { da, zu } = holt; teil('fahrt', m(buero ? buero[1] : holt.los), m(da)); if (zu) teil(ich + ' puffer', m(da), m(zu)); klotz(ich, k, m(zu || da)); if (zu) teile.push(`<i class="zu" style="left:${aufBahn(m(zu))}%"></i>`);
      if (zu && holt.puffer < 0) sagt(`Zu spät: Um ${esc(zu)} Uhr macht ${hausName(ort)} zu`, 'rot rechts'); else sagt(`<b>${da}</b> ${fremdeHand(ort) ? `bei ${esc(wer(ort))} ` : ''}abholen${zu ? `, ${holt.puffer} Min. Puffer` : ''}`, 'rechts');
    }
  } else if (art === 'zusammen') klotz('z', `Mit ${an} zusammen`);
  else if (art === 'offen') klotz('offen', d.n === 'offen' ? 'Noch offen' : 'Betreuung noch offen');
  else if (art === 'urlaub') { klotz(ich, `Urlaub mit ${k}`); if (!wach) sagt(`${k} kommt morgens zu dir`); if (!schlaf) sagt(`Abends zu ${esc(wer(d.n))}`, 'rechts'); }
  else if (wach && schlaf) klotz(ich, `${k} ist bei dir`);
  else if (wach) { klotz(ich, k, von, mitte); sagt(`Übergabe an ${esc(wer(d.n))}`, 'rechts'); } else if (schlaf) { klotz(ich, k, mitte, bis); sagt(`${k} kommt zu dir`, 'rechts'); } else teil('ruhig', von, bis, 'Frei');
  if (P.oma(d.n) && !wach && (D.arbeit || bringt || art !== 'buero')) sagt(`${k} ist bei ${esc(wer(d.n))}`, worte.length ? 'rechts' : '');
  return `<li data-s="${d.s}"${d.s === P.today() ? ' class="jetzt"' : ''}><span class="wtag${d.ft || P.dow(d.s) === 6 ? ' rot' : ''}">${P.WT[P.dow(d.s)]} <span>${+d.s.slice(8)}.</span></span><div class="bahn">${teile.join('')}</div>${worte.length ? `<p>${worte.join('')}</p>` : ''}${notizen(d.s).map(n => `<p class="mut nz">${ic('notiz')}<span>${esc(n.text)}</span></p>`).join('')}</li>`;
}
// Eine Woche als Balken aus 14 halben Tagen: vormittags zählt, wo das Kind aufwacht, danach, wo es schläft
function wochenreihe(mo, an) {
  const l = dieWoche(mo), k = kind(), st = [], tage = f => l.filter(f).map(x => P.WT[P.dow(x.d.s)]).join(', '), naechte = tage(x => x.schlaf), urlaub = tage(x => x.d.art === 'betreuung' && [ich, 'z'].includes(x.d.c)), s = std(l);
  const oma = meineOma(), wo = w => w === ich || w === oma ? w : '';
  l.flatMap(x => ({ urlaub: ['Urlaub', 'Urlaub'], zusammen: ['zusammen', 'zusammen'], offen: ['offen', 'offen'] }[x.art] || [x.d.c === oma ? oma : wo(x.d.m), wo(x.d.n)])).forEach((w, i) => { const v = st.at(-1); if (v && v.w === w) v.n++; else st.push({ w, i, n: 1 }); });
  return `<button class="wr${l.some(x => x.d.ferien && x.d.art !== 'frei') ? ' fe' : ''}" data-act="mo" data-v="${mo}"${an ? ' aria-current="true"' : ''} aria-label="${esc(`Woche ab ${P.lang(mo)} ${mo.slice(0, 4)}: ${naechte ? `${k} schläft bei dir: ${naechte}` : `${k} schläft nicht bei dir`}.${tage(x => (P.bei(x.d.c) ? x.d.c : x.d.n) === oma) ? ` Bei ${wer(oma)}: ${tage(x => (P.bei(x.d.c) ? x.d.c : x.d.n) === oma)}.` : ''}${urlaub ? ` Urlaub: ${urlaub}.` : ''}${D.arbeit ? ` ${begriffe().wort} ${s} Stunden` : ''}`)}"><span>${P.vonBis(mo, mo, true)}</span><span class="halb">${st.filter(x => x.w).map(({ w, i, n }) => `<i class="${{ Urlaub: ich, zusammen: 'z' }[w] || w}" style="grid-column:${i + 1}/span ${n}">${w === 'Urlaub' && n < 4 ? 'U' : w === oma ? n > 3 ? esc(kurzname(w)) : '' : w !== ich && n > 3 ? w : ''}</i>`).join('')}</span><span>${!D.arbeit ? '' : s === '0:00' ? '–' : s}</span></button>`;
}
const orte = () => { const l = [...(cfg.kitaBis >= P.today() ? ['kita'] : []), ...(cfg.schuleAb ? ['schule'] : [])]; return l.length ? l : ['kita']; }; // wohin das Kind ab jetzt geht
function gerechnet() {
  const z = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`, k = esc(kind()), { wege = {}, pause } = D.arbeit, min = n => zahl(n, 'Minute', 'Minuten'), l = orte(), w = begriffe(), stunden = P.wochenstunden(gang(meiner), ich, D.arbeit, cfg), zus = stunden.reduce((x, y) => x + y);
  const ort = o => { const [auf, zu] = cfg.oeffnung[o], { bringt, holt } = P.dienst({ s: '2027-02-03', m: ich, n: ich, art: 'normal', c: '', ort: o }, ich, D.arbeit, cfg); return z(o === 'kita' ? 'Kita' : 'Schule', `${zu ? `Dort ist von ${esc(auf)} bis ${esc(zu)} Uhr jemand für ${k} da. ` : ''}Du bringst ${k} um ${bringt.da} Uhr und bist um ${holt.da} Uhr wieder dort.${zu && holt.puffer >= 0 ? ` Das sind ${min(holt.puffer)} Puffer. Losfahren musst du spätestens um ${holt.spaet} Uhr.` : ''}`); };
  const wegeSatz = (i, woher) => `${woher} ${l.filter(o => wege[o]).map(o => `${o === 'kita' ? 'zur Kita' : 'zur Schule'} ${min(wege[o][i])}`).join(', ')}.`;
  return `<details id="gerechnet"><summary>So ist gerechnet</summary><ul class="fakten">${l.map(ort).join('')}${l.some(o => wege[o]) ? z('Wege', `${wegeSatz(0, 'Von zu Hause')}<br>${wegeSatz(1, w.von)}`) : ''}${z(w.wort, `${pause == null ? 'Dauert ein Tag länger als sechs Stunden, sind 30 Minuten Pause abgezogen, bei mehr als neun Stunden 45. ' : pause ? `Jeden Tag sind ${min(pause)} Pause abgezogen. ` : ''}${stunden.length > 2 ? 'Vier' : 'Zwei'} normale Wochen ergeben zusammen ${glatt(P.stunden(zus))} Stunden, im Schnitt ${glatt(P.stunden(Math.round(zus / stunden.length)))} in der Woche.`)}${z('Plan', anzahl() || meine().length ? 'Deine Wünsche sind schon mit drin, auch wenn sie noch nicht abgemacht sind.' : einig() ? 'So wie ihr ihn abgemacht habt.' : 'So wie er im Entwurf steht.')}${D.arbeit.klaeren ? z('Zu klären', esc(D.arbeit.klaeren)) : ''}${z('Ändern', `${selbst() ? 'Mit „Arbeitszeiten ändern“ weiter oben.' : 'Andere Zeiten trägt Claude für dich ein.'} Diesen Bereich siehst nur du.`)}</ul></details>`;
}

/* ---------- Arbeitszeiten selbst eintragen ----------
   f.tage = an diesen Wochentagen arbeite ich (0 = Montag), f.b0 bis f.e4 = Beginn und Ende, f.fest = Tage, deren Zeiten ich selbst gewählt habe. Die anderen schlägt die App vor.
   f.k0, f.k1 = Minuten von zu Hause und von der Arbeit zur Kita, f.s0, f.s1 = zur Schule. Leer heißt: So wie zur Kita. */
const UEBLICH = ['8:30', '14:30'], zweistellig = t => t.padStart(5, '0'), wegeAus = f => ({ kita: [+f.k0, +f.k1], schule: [+(f.s0 || f.k0), +(f.s1 || f.k1)] });
const passend = (f, i) => P.zeitfenster(P.wochendienst(gang(meiner), ich)[i], wegeAus(f), cfg, orte());
// Vorschlag für einen Tag, auf Viertelstunden gerundet: So früh, wie es nach dem Bringen geht, und so lange, dass beim Abholen noch Luft ist
function schlageVor(f) {
  for (let i = 0; i < 5; i++) if (!f.fest[i]) {
    const { ab, bis, schluss } = passend(f, i), viertel = (t, r) => P.stunden(Math[r](P.min(t) / 15) * 15), spaet = bis && viertel(bis, 'ceil');
    f['b' + i] = zweistellig(ab ? viertel(ab, 'ceil') : UEBLICH[0]); f['e' + i] = zweistellig(!bis ? UEBLICH[1] : schluss && P.min(schluss) - P.min(spaet) < 15 ? viertel(bis, 'floor') : spaet);
  }
}
function urteil(f, i) {
  const b = f['b' + i], e = f['e' + i], { ab, schluss } = passend(f, i), l = []; if (!b || !e) return 'Bitte wähle Beginn und Ende.'; if (P.min(e) <= P.min(b)) return 'Das Ende liegt vor dem Beginn.';
  if (ab && P.min(b) < P.min(ab)) l.push(`Zu früh: Wenn du ${kind()} bringst, bist du erst um ${ab} Uhr da.`);
  if (schluss) {
    const o = orte().find(o => cfg.oeffnung[o][1] && P.min(cfg.oeffnung[o][1]) - wegeAus(f)[o][1] === P.min(schluss)), rest = P.min(schluss) - P.min(e);
    if (rest < 0) l.push(`Zu spät: Um ${cfg.oeffnung[o][1]} Uhr macht ${hausName(o)} zu. Geh spätestens um ${schluss} Uhr los.`); else if (rest < 15) l.push(`Etwas knapp: Dann ${rest ? `bleiben nur ${zahl(rest, 'Minute', 'Minuten')}` : 'bleibt keine Minute'}, bis ${hausName(o)} zumacht.`);
  }
  return l.join(' ') || 'Passt';
}
function dienstsatz({ bringt, holt }) { // 0 = nie, 1 = in manchen Wochen, 2 = in jeder Woche
  const k = kind(), lang = gang(meiner).length > 14, selten = lang ? 'in manchen Wochen' : 'jede zweite Woche', gross = lang ? 'In manchen Wochen' : 'Jede zweite Woche';
  return !bringt && !holt ? `${k} ist bei ${du()}.` : bringt === 2 && holt === 2 ? `Du bringst ${k} vorher und holst ${k} danach ab.` : bringt === 2 ? `Du bringst ${k} vorher${holt ? `, ${selten} holst du ${k} auch danach ab` : ''}.`
    : holt === 2 ? `Du holst ${k} danach ab${bringt ? `, ${selten} bringst du ${k} auch vorher` : ''}.` : bringt && holt ? `${gross} bringst du ${k} vorher, ${selten} holst du ${k} danach ab.` : bringt ? `${gross} bringst du ${k} vorher.` : `${gross} holst du ${k} danach ab.`;
}
function arbeitFelder() { // Was schon eingetragen ist, sonst ein Vorschlag
  const a = D.arbeit, f = { tage: a ? [0, 1, 2, 3, 4].filter(i => a.buero[i]) : cfg.arbeitstage[ich].filter(i => i < 5), fest: {}, k0: String(weg('kita')[0]), k1: String(weg('kita')[1]) };
  if (a?.wege?.schule && String(a.wege.schule) !== String(a.wege.kita)) [f.s0, f.s1] = a.wege.schule.map(String);
  for (const i of a ? f.tage : []) { f.fest[i] = true; [f['b' + i], f['e' + i]] = a.buero[i].map(zweistellig); }
  schlageVor(f); return f;
}
const arbeitsminuten = f => f.tage.reduce((n, i) => { const d = f['b' + i] && f['e' + i] ? P.min(f['e' + i]) - P.min(f['b' + i]) : 0; return n + (d > 0 ? d - P.ruhe(d) : 0); }, 0);
function sArbeit({ f }) {
  const wd = P.wochendienst(gang(meiner), ich), l = orte(), strecke = (feld, text, wert) => `<label class="strecke">${text}<select data-feld="${feld}">${Array.from({ length: 18 }, (_, i) => 5 * i + 5).map(n => `<option value="${n}"${n === +wert ? ' selected' : ''}>${n} Minuten</option>`).join('')}</select></label>`;
  const wege = (o, x) => { const zur = o === 'kita' ? 'zur Kita' : 'zur Schule'; return strecke(x + 0, `Von zu Hause ${zur}`, f[x + 0] || f.k0) + strecke(x + 1, `Von der Arbeit ${zur}`, f[x + 1] || f.k1); };
  const tage = f.tage.map(i => { const u = urteil(f, i); return `<div class="atag"><h4>${P.WTL[i]}</h4><p>${esc(dienstsatz(wd[i]))}</p><div class="zeiten"><input type="time" data-feld="b${i}" aria-label="${P.WTL[i]}, Beginn" value="${f['b' + i]}"><span>bis</span><input type="time" data-feld="e${i}" aria-label="${P.WTL[i]}, Ende" value="${f['e' + i]}"></div><p class="urteil${u === 'Passt' ? ' gut' : ''}" role="status">${u === 'Passt' ? ic('haken') : ''}${esc(u)}</p></div>`; }).join('');
  return ['Deine Arbeitszeiten', `<p>Nur du siehst das. Die App rechnet damit aus, ob Bringen und Abholen dazu passen.</p>
  <h3>An welchen Tagen arbeitest du?</h3><div class="atage">${[0, 1, 2, 3, 4].map(i => `<button class="kz" data-act="atag" data-v="${i}" aria-pressed="${f.tage.includes(i)}" aria-label="${P.WTL[i]}">${P.WT[i]}</button>`).join('')}</div>
  <h3>Wie lange bist du unterwegs?</h3>${wege(l[0], l[0] === 'kita' ? 'k' : 's')}${l.length > 1 ? `<details id="wegschule"><summary>Zur Schule ist es anders weit</summary>${wege('schule', 's')}</details>` : ''}
  ${tage ? `<h3>Von wann bis wann?</h3>${tage}<p class="summe">Zusammen <b>${glatt(P.stunden(arbeitsminuten(f)))} Stunden</b> in der Woche<br><span class="mut">Pausen sind schon abgezogen</span></p>` : ''}`,
    `${D.arbeit ? '<button class="btn" data-act="arbeitweg">Arbeitszeiten löschen</button>' : ''}<button class="btn voll" data-act="arbeitja">Speichern</button>`];
}

/* ---------- Arbeitszeiten als Datei für den Kalender bei der Arbeit ----------
   Sie entsteht auf dem Gerät und geht nirgendwohin. Darin steht nur, wann jemand da ist, nichts über das Kind. f.monate = wie weit, f.ohne = ohne Abwesenheiten.
   Der Merker (D.merker.datei) hält eine Prüfsumme fest. Passt sie nicht mehr zum Plan, sagt die App Bescheid. */
const meineTermine = ({ von, bis, weg }) => P.arbeitstermine(meiner, ich, D.arbeit, cfg, von, bis, weg);
const pruefsumme = x => { let h = 5381; for (const c of JSON.stringify(x)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const dateiWahl = f => { const von = planAb(), [y, m, d] = von.split('-').map(Number); return { von, bis: P.add(P.iso(Date.UTC(y, m - 1 + f.monate, d)), -1), weg: !f.ohne }; };
function veraltet() {
  const x = D.merker.datei; if (!x || !D.arbeit || x.bis < P.today() || pruefsumme(meineTermine(x)) === x.summe) return '';
  return `<div class="hinweis datei"><div><p><b>Deine ${begriffe().zeiten} haben sich geändert.</b> Die Datei in deinem Kalender stimmt nicht mehr.</p><button class="btn voll" data-act="datei">Neue Datei</button></div></div>`;
}
function sDatei({ f }) {
  const w = begriffe(), x = dateiWahl(f), l = meineTermine(x), schau = l.filter(t => t.art === 'da').slice(0, 5), danach = t => l.some(y => y.art === 'weg' && y.von === t.von && y.zeit?.[0] === t.zeit[1]);
  return [`${w.zeiten} für Outlook`, `<p>Die App macht daraus eine Datei für deinen Kalender bei der Arbeit. Von ${esc(kind())} steht nichts darin. So sehen es deine Kollegen:</p>
  <ul class="schau">${schau.map(t => `<li><b>${P.lang(t.von)}</b><span>${w.da} ${t.zeit.join(' bis ')} Uhr${danach(t) ? ', danach abwesend' : ''}</span></li>`).join('')}</ul>
  <h3>Für welche Zeit?</h3><div class="wahl drei">${[3, 6, 12].map(n => klotz('monate', n, `${n} Monate`, f.monate === n, 'still')).join('')}</div><p class="mut" style="margin-top:8px">${P.mitJahr(x.von, x.bis)}</p>
  <label class="haken"><input type="checkbox" data-act="ohneweg"${x.weg ? ' checked' : ''}><span>Auch eintragen, wann du nicht da bist</span></label>
  <h3>So kommt sie in deinen Kalender</h3><ol class="folge">${D.merker.datei ? `<li>Lösche zuerst die alten Einträge: Suche in Outlook nach „${w.zeiten}“. Sonst steht alles doppelt da.</li>` : ''}<li>Speichere die Datei hier auf deinem Rechner.</li><li>Öffne Outlook und dort den Kalender. Klicke auf „Kalender hinzufügen“ und dann auf „Aus Datei hochladen“.</li><li>Wähle die Datei und deinen Kalender, dann „Importieren“. Teams zeigt danach dasselbe.</li></ol>
  <p class="mut">Im klassischen Outlook: Datei, Öffnen und exportieren, Kalender öffnen, dann „Importieren“. Sehen Kollegen nur „Beschäftigt“, gib ihnen beim Freigeben das Recht „Kann Titel und Standorte sehen“.</p>`,
    '<button class="btn voll" data-act="dateija">Datei speichern</button>'];
}

/* ---------- Ferienplaner ----------
   Eine Reihe nach Datum: Ferien Woche für Woche, dazwischen einzelne Tage (Feiertage, Schließtage, Geburtstage, Einschulung).
   Es gibt nur einen Weg, etwas zu ändern: Tage antippen (U.wahl), dann in der Leiste unten einen Namen. Jeder Tag steht für sich. */
const abschnitt = s => ferien.flatMap(P.abschnitte).find(a => a.von <= s && s <= a.bis);
const dran = d => d.art === 'normal' && d.ort === 'kita' ? 'w' : P.wer(d), dranname = w => w === 'w' ? 'Kita' : wer(w); // Wer steht an diesem Tag da? In der Kitazeit die Kita, nach der Schule, bei wem das Kind dann ist
const neuheit = d => d.art !== 'betreuung' || (d.c || 'offen') === d.n ? d.stc || d.stn : d.stc; // An einem Betreuungstag zählt der Tag, die Nacht nur, wenn sie dazugehört
function vFerien() {
  const h = P.today(), st = meiner.start(), von = st > h ? st : h, bis = P.add(h, 365), liste = ferien.filter(f => f.to >= von), nah = liste.filter(f => f.from <= bis), fern = liste.filter(f => f.from > bis).slice(0, 7);
  const kleine = (a, b) => { const l = P.anlaesse(cfg, a, b); return [...l, ...P.freieTage(meiner, a < von ? von : a, b).filter(x => !l.some(y => y.s === x.s))]; };
  return `${hinweis()}<div class="inh schmal"><p class="anleitung">Tippe auf die Tage, die du belegen möchtest. Dann wähle unten, wer ${esc(kind())} hat.</p>
  ${reihe(nah, kleine(h, bis))}
  ${fern.length ? `<details id="spaeter"><summary><h2>Spätere Ferien</h2></summary>${reihe(fern, kleine(P.add(bis, 1), fern.at(-1).to))}</details>` : ''}${zahlen(von)}
  <div class="unten"><button class="btn" data-act="ferien">${ic('neu')}Ferien aktualisieren</button></div></div>`;
}
// Alles untereinander. Einzelne Tage, die aufeinander folgen, teilen sich einen Kasten, jedes Jahr hat eine Überschrift.
function reihe(grosse, kleine) {
  const l = [...grosse.map(f => f.from === f.to ? { s: f.from, name: f.name, art: f.id.split('-')[0], id: 'f-' + f.id } : { s: f.from, f }), ...kleine].sort((x, y) => x.s < y.s ? -1 : x.s > y.s ? 1 : 0); let html = '', jahr = '', auf = false;
  const zu = () => { if (auf) html += '</section>'; auf = false; };
  for (const x of l) {
    if (x.s.slice(0, 4) !== jahr) { zu(); jahr = x.s.slice(0, 4); html += `<h2 class="jahr">${jahr}</h2>`; }
    if (x.f) { zu(); html += vBlock(x.f); } else { if (!auf) html += '<section class="fk">'; auf = true; html += einzeltag(x); }
  }
  zu(); return `<div class="raster">${html}</div>`;
}
const vBlock = f => `<section class="fk" id="f-${f.id}"><header>${bildchen(f)}<div><h2>${esc(f.name)}</h2><p class="mut">${P.vonBis(f.from, f.to)}</p>${f.kitaBis ? `<p class="mut">Letzter Kita-Tag: ${P.lang(f.kitaBis)}</p>` : ''}</div></header><div class="wt" aria-hidden="true">${P.WT.map(w => `<span>${w}</span>`).join('')}</div>${P.abschnitte(f).map(ferienwoche).join('')}</section>`;
const ansage = (d, name) => esc(`${P.lang(d.s)}: ${[name, d.ft !== name && d.ft, dranname(dran(d))].filter(Boolean).join(', ')}${{ neu: ', dein Wunsch', vor: ', dein Vorschlag' }[neuheit(d)] || ''}${fremd(d.s, d.s).length ? `, Vorschlag von ${du()}` : ''}`);
const gastzeile = (von, bis) => fremd(von, bis).length ? `<p class="statt">${ic('brief')}Vorschlag von ${esc(du())}</p>` : '';
// Eine Woche: Oben steht die Zahl jedes Tages, darunter ein Klotz. Tage mit demselben Namen teilen sich einen. Antippen lässt sich jeder Tag einzeln.
function ferienwoche(a, i, alle) {
  const l = P.range(a.von, a.bis).map(tag), o = [], ft = l.filter(d => d.ft), mon = s => P.MON[+s.slice(5, 7) - 1], neu = [...new Set([a.von, a.bis].map(mon))];
  for (const d of l) { const w = dran(d), st = w === 'w' || w === 'offen' ? '' : neuheit(d), x = o.at(-1); if (x && x.w === w) { x.n++; x.st = [x.st, st].includes('neu') ? 'neu' : x.st || st; } else o.push({ w, st, n: 1, col: P.dow(d.s) + 1 }); }
  const text = ({ w, n }) => n > 1 ? w === 'offen' ? 'Noch offen' : dranname(w) : { offen: 'offen', g: 'Ganz\u00adtag' }[w] || (w === 'w' ? 'Kita' : kurzname(w));
  return `<div class="wz" data-von="${a.von}">${!i || mon(alle[i - 1].bis) !== mon(a.von) || neu.length > 1 ? `<h3>${neu.join(' und ')}</h3>` : ''}<div class="tage">${o.map(x => `<span class="kz ${farbe(x.w)} ${x.st}${x.n > 1 ? '' : text(x).length > 5 ? ' eng' : ' ein'}" style="grid-column:${x.col}/span ${x.n}">${esc(text(x))}</span>`).join('')}${l.map(d => `<button class="tg${d.ft || P.dow(d.s) === 6 ? ' rot' : ''}" style="grid-column:${P.dow(d.s) + 1}" data-act="waehle" data-v="${d.s}" aria-pressed="${U.wahl.includes(d.s)}" aria-label="${ansage(d)}"><span class="nr">${+d.s.slice(8)}</span></button>`).join('')}</div>${ft.length ? `<p class="statt"><i class="ft"></i>${ft.map(d => `${P.vonBis(d.s, d.s)}: ${esc(d.ft)}`).join(', ')}</p>` : ''}${gastzeile(a.von, a.bis)}</div>`;
}
function einzeltag({ s, name, art, alter, hinweis, id }) {
  const d = tag(s), w = dran(d), dazu = alter > 0 ? `${kind()} wird ${alter}` : hinweis || (art ? '' : d.ft ? 'Feiertag' : d.grund ? `${ortName(d)} zu` : '');
  return `<div class="wz" data-von="${s}"${id ? ` id="${id}"` : ''}><button class="et" data-act="waehle" data-v="${s}" aria-pressed="${U.wahl.includes(s)}" aria-label="${ansage(d, name)}">${malbild(art || (d.ft ? 'feiertag' : d.grund ? 'zu' : 'sommer'))}<span><b>${esc(name)}</b><span>${P.lang(s)}</span>${dazu ? `<span>${esc(dazu)}</span>` : ''}</span>${w ? `<span class="kz ${farbe(w)} ${w === 'offen' ? '' : neuheit(d)}">${esc(w === 'offen' ? 'offen' : w === 'w' ? 'Kita' : kurzname(w))}</span>` : ''}</button>${gastzeile(s, s)}</div>`;
}
// Tage in Worten: „vom 9. bis 13. August“, „am 26. und 28. Oktober“
function wann(tage) {
  const l = []; for (const s of tage) { const x = l.at(-1); if (x && P.add(x[1], 1) === s) x[1] = s; else l.push([s, s]); }
  const mon = s => s.slice(0, 7), einzeln = l.every(([x, y]) => x === y && mon(x) === mon(tage[0]));
  return l.length > 3 ? `an diesen ${tage.length} Tagen` : l.length > 1 && einzeln ? `am ${l.slice(0, -1).map(([s]) => +s.slice(8) + '.').join(', ')} und ${P.vonBis(tage.at(-1), tage.at(-1))}` : l.map(([x, y]) => `${x === y ? 'am' : 'vom'} ${P.vonBis(x, y)}`).join(' und ');
}
// Die Namen unten: Wer hat das Kind an den angetippten Tagen? Es stehen nur Möglichkeiten da, die es an diesen Tagen gibt.
function namen() {
  const t = U.wahl.map(tag), w = new Set(t.map(dran)), an = w.size === 1 ? [...w][0] : '?', a = abschnitt(U.wahl[0]), woche = a && t.every(d => a.von <= d.s && d.s <= a.bis) ? P.range(a.von, a.bis) : [], mofr = woche.filter(s => P.dow(s) < 5), fehlt = l => l.length > 1 && l.join() !== U.wahl.join();
  const ganztag = t.some(d => d.grund && d.ort === 'schule' && d.grund !== 'Einschulung'), kita = t.some(d => d.ort === 'kita' && d.art !== 'frei' && !d.grund);
  const wahl = [...PERS, 'z', ...(ganztag ? ['g'] : []), ...(kita ? ['w'] : []), 'oa', 'ob', ...(t.some(d => d.grund || d.block && !kita) ? [''] : [])];
  return `<div class="namen"><div class="ko"><h3>Wer hat ${esc(kind())} ${wann(U.wahl)}?</h3><button class="btn rund" data-act="abwaehlen" aria-label="Auswahl aufheben">${ic('zu')}</button></div>
  ${fehlt(mofr) || fehlt(woche) ? `<p class="auch">${mofr.length < woche.length && fehlt(mofr) ? '<button class="btn" data-act="auch" data-v="mofr">Montag bis Freitag</button>' : ''}${fehlt(woche) ? '<button class="btn" data-act="auch" data-v="woche">Ganze Woche</button>' : ''}</p>` : ''}
  <div class="wahl${wahl.length > 6 ? ' vierer' : ''}">${wahl.map(v => klotz('belege', v, dranname(v), (an === 'offen' ? '' : an) === v)).join('')}</div></div>`;
}
// Reicht der Urlaub noch? Nur wenn nicht, sagt die App etwas.
function urlaubFehlt(tage) {
  const l = []; for (const y of new Set(tage.map(s => s.slice(0, 4)))) for (const p of PERS) { const n = meiner.urlaub(p, y) - cfg.urlaub[p]; if (n > 0 && tage.some(s => [p, 'z'].includes(meiner.day(s).c))) l.push(`Für ${y} reichen die ${cfg.urlaub[p]} Urlaubstage von ${nm(p)} so nicht: Es ${n === 1 ? 'fehlt einer' : `fehlen ${n}`}.`); }
  return l.join(' ');
}
// Zahlen helfen beim Planen, sollen aber nichts vergleichen. Darum stehen sie zugeklappt am Ende.
function zahlen(von) {
  const jahre = [0, 1, 2, 3].map(i => +von.slice(0, 4) + i).filter(y => PERS.some(p => meiner.urlaub(p, y))), nt = meiner.tage(von, P.add(von, 363));
  return `<details id="zahlen"><summary>Wie viel Urlaub ist noch frei?</summary><p>Das bleibt übrig, wenn ihr die Ferien so plant:</p><ul class="fakten">${jahre.map(y => `<li><b>${y}</b><span>${PERS.map(p => `${esc(nm(p))} noch ${cfg.urlaub[p] - meiner.urlaub(p, y)} von ${cfg.urlaub[p]} Tagen`).join('<br>')}</span></li>`).join('')}</ul><p class="mut">Einzelne freie Tage der Schule kommen dazu, sobald sie feststehen.</p>${nt.a + nt.b ? `<p class="mut">Tage in den ersten 12 Monaten: ${PERS.map(p => `${nt[p]} für ${esc(nm(p))}`).join(', ')}. ${PERS.map((p, i) => `Tage bei ${esc(cfg.omas[p])}${i ? '' : ' zählen'} für ${esc(nm(p))}`).join(', ')}.</p>` : ''}</details>`;
}

/* ---------- Vorschläge ---------- */
const marke = w => `<span class="kz tn ${farbe(w)}">${esc(wer(w))}</span>`;
// Eine Änderung: Wann, bisher, neu
const zusatz = g => g.nurNacht ? 'Nur der Abend und die Nacht' : g.ab ? `Ab ${P.WTL[P.dow(g.ab)]}abend` : g.nurTag ? 'Nur am Tag' : g.ohneKita ? 'Urlaub, ohne Kita' : '';
const zeile = (g, weg) => `<li class="az${weg ? ' mitweg' : ''}"><p>${esc(P.mitJahr(g.von, g.bis))}</p>${g.alt.map(marke).join('')}${ic('pfeil')}${g.neu.map(marke).join('')}${zusatz(g) ? `<small>${zusatz(g)}</small>` : ''}${weg ? `<button class="weg" data-act="raus" data-v="${g.ab || g.von}" data-bis="${g.bis}" aria-label="${P.mitJahr(g.von, g.bis)} entfernen">${ic('zu')}</button>` : ''}</li>`;
const zeilen = (r, gr, weg) => (r ? `<div style="margin-top:10px"><p class="reihe" style="justify-content:space-between;flex-wrap:nowrap"><b>${taktname(r.pat) ? `Takt ${taktname(r.pat)} ab` : 'Ab'} ${P.datum(r.from)}, alle ${wochenzahl(r.pat)} Wochen von vorn:</b>${weg ? `<button class="weg" style="position:static;margin:0" data-act="raus" data-v="r" aria-label="Takt entfernen">${ic('zu')}</button>` : ''}</p>${muster(r.pat)}</div>` : '') + (gr.length ? `<ul class="azs">${gr.map(g => zeile(g, weg)).join('')}</ul>` : '');
const wochenzahl = pat => pat.length > 14 ? 'vier' : 'zwei';
// Die Nächte eines Takts, jede Woche eine Reihe. act = ein Tipp darauf tut etwas, hier = dieser Tag ist gerade dran
const muster = (pat, act, hier = -1) => `<div class="muster">${P.WT.map(w => `<span>${w}</span>`).join('')}${[...pat].map((p, i) => act ? `<button class="kz ${farbe(p)}" data-act="${act}" data-v="${i}"${i === hier ? ' aria-current="true"' : ''} aria-label="${P.WTL[i % 7]}, Woche ${Math.floor(i / 7) + 1}: ${esc(nm(p))}">${esc(nm(p).slice(0, 4))}</button>` : `<div class="kz ${farbe(p)}">${esc(nm(p).slice(0, 4))}</div>`).join('')}</div>`;
function vVorschlaege() {
  const neueste = (x, y) => y.at - x.at, dran = antwort().sort(neueste), weg = meine().sort(neueste), alt = D.vor.filter(p => p.status !== 'offen').sort((x, y) => y.decidedAt - x.decidedAt), an = esc(du());
  const leer = `<div class="leerbild"><svg viewBox="0 0 150 90" aria-hidden="true"><path d="M20 26a8 8 0 0 1 8-8h94a8 8 0 0 1 8 8v48a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8z" fill="#fff3cf"/><path d="M20 74a8 8 0 0 0 8 8h94a8 8 0 0 0 8-8L87 48 75 57l-12-9z" fill="#ffcf4d"/><path d="M22 21l53 38 53-38" fill="none" stroke="#e9a81c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M75 37c-9-7-15-11-15-18a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 7-6 11-15 18z" fill="#d6336c"/></svg><h2>Gerade ist nichts offen</h2><p>${einig() ? 'Möchtest du etwas anders haben?' : 'Der Plan ist noch ein Entwurf. Möchtest du etwas anders haben?'} Tippe im Kalender oder unter Ferien auf einen Tag.</p><div class="reihe"><button class="btn" data-act="tab" data-v="kalender">Zum Kalender</button><button class="btn" data-act="tab" data-v="ferien">Zu den Ferien</button>${einig() || anzahl() ? '' : '<button class="btn voll" data-act="schicken">Entwurf passt für mich</button>'}</div></div>`;
  return `<div class="inh schmal">${dran.length ? `<h2>Für dich</h2>${dran.map(karte).join('')}` : ''}${weg.length ? `<h2>Liegt bei ${an}</h2>${weg.map(karte).join('')}` : ''}${dran.length || weg.length ? '' : leer}${alt.length ? `<details id="alt"><summary>Frühere Vorschläge (${alt.length})</summary>${alt.map(karte).join('')}</details>` : ''}</div>`;
}
const STATUS = { angenommen: 'Abgemacht', abgelehnt: 'Passt nicht', zurueck: 'Zurückgezogen', ersetzt: 'Geändert' };
function karte(p) {
  const meins = p.by === ich, offen = p.status === 'offen', kn = (akt, t, art = '') => `<button class="btn ${art}" data-act="${akt}" data-v="${esc(p.id)}">${t}</button>`, k = kommentare(p.id);
  const gr = offen || !p.zeilen ? P.gruppen(p.d || {}, p.r ? mach([...ja, { r: p.r }]) : gilt, mach([...ja, p])) : p.zeilen, leer = !p.r && !gr.length;
  const satz = !offen || !p.ganz || einig() ? '' : leer ? `${esc(nm(p.by))} ist mit dem Plan einverstanden, so wie er im Entwurf steht. ` : '';
  return `<article class="vs${offen && !meins ? ' dran' : ''}"><p class="reihe">${marke(p.by)}<span class="mut">${offen ? zeit(p.at) : `${STATUS[p.status] || ''}, ${zeit(p.decidedAt)}`}</span></p>
  <h3>${esc(p.title)}</h3>${satz || offen && p.ganz && !einig() ? `<p>${satz}${meins ? `Sagt ${esc(du())} Ja, ist alles abgemacht.` : 'Sagst du Ja, ist alles abgemacht.'}</p>` : ''}${zeilen(p.r, gr)}${p.msg ? `<p class="zitat">„${esc(p.msg)}“</p>` : ''}${p.antwort ? `<p class="zitat"><b>${esc(nm(p.decidedBy))}:</b> „${esc(p.antwort)}“</p>` : ''}${k.map(sprechblase).join('')}
  <div class="reihe">${!offen ? '' : meins ? kn('text', 'Nachricht kopieren') + kn('gegen', 'Ändern') + kn('zurueck', 'Zurückziehen') : kn('ja', 'Ja, passt', 'voll') + kn('gegen', 'Etwas ändern') + kn('nein', 'Passt nicht')}${kn('komm', 'Antworten')}</div></article>`;
}
const sprechblase = x => `<div class="komm"><small><b style="color:var(--ink)">${esc(nm(x.by))}</b><span>${zeit(x.at)}</span></small>${esc(x.text)}</div>`;

/* ---------- Hilfe ---------- */
function vHilfe() {
  const k = esc(kind()), an = esc(du()), z = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`, uhr = o => `${cfg.oeffnung[o][1] ? `Betreuung von ${esc(cfg.oeffnung[o][0])} bis ${esc(cfg.oeffnung[o][1])} Uhr. ` : ''}Bringen um ${esc(cfg.zeiten[o][0])} Uhr, Abholen um ${esc(cfg.zeiten[o][1])} Uhr.`;
  const werktage = l => l.length > 2 && l.every((x, i) => !i || x === l[i - 1] + 1) ? `${P.WT[l[0]]} bis ${P.WT[l[l.length - 1]]}` : l.map(i => P.WT[i]).join(', '), st = gilt.start(), rh = st ? gang(gilt, st) : '';
  const alles = Object.assign({}, ...ja.map(p => p.d || {})), gr = st ? P.gruppen(alles, mach(ja.filter(p => p.r).map(({ r }) => ({ r }))), gilt) : [];
  return `<div class="inh schmal"><section><h2>So geht es</h2><ol class="schritte">
  <li><span class="probe">${bauklotz('morgens', 'a', nm('a'))}${bauklotz('nachts', 'b', nm('b'))}</span><span>Der Mond zeigt, bei wem ${k} schläft. Stehen zwei Namen da, ist Wechsel: Oben, wer morgens bringt, unten, wer abholt.</span></li>
  <li><span class="kz ${ich} neu">${esc(nm(ich))}</span><span>Möchtest du etwas anders haben? Tippe im Kalender oder unter Ferien auf einen Tag und wähle, wer ${k} hat. Gestrichelt heißt: Noch nicht abgemacht.</span></li>
  <li><span class="btn voll">An ${an}</span><span>Die App merkt sich alles als deinen Wunschplan. Nur du siehst ihn, bis du ihn an ${an} schickst.</span></li>
  <li><span class="btn voll">Ja, passt</span><span>Abgemacht ist es erst, wenn die andere Person Ja sagt. ${heim ? 'Wer Mitteilungen eingeschaltet hat, erfährt sofort davon.' : 'Die App meldet sich nicht von selbst: Schreib kurz eine Nachricht, wenn du etwas geschickt hast.'}</span></li></ol></section>
  ${heim ? vGeraete() : ''}
  <section><h2>Jede normale Woche</h2><p style="margin-top:6px">Das wiederholt sich alle ${wochenzahl(rh)} Wochen${taktname(rh) ? `. Der Takt heißt ${taktname(rh)}` : ''}:</p>${rh ? muster(rh) : ''}<button class="btn" data-act="takte">Takte durchspielen</button>
  <details id="worte"><summary>Alles andere in Worten</summary><ul class="azs">${gr.map(g => `<li class="az"><p>${P.mitJahr(g.von, g.bis)}</p>${g.neu.map(marke).join('')}</li>`).join('')}</ul></details></section>
  <section><h2>Das steht fest</h2><p class="mut" style="margin-top:6px">Damit rechnet der Kalender. Hier müsst ihr nichts einstellen.</p>
  <ul class="fakten">${cfg.kitaBis ? z('Kita', `Bis ${P.datum(cfg.kitaBis)}. ${uhr('kita')}`) : ''}${cfg.schuleAb ? z('Schule', `Ab ${P.datum(cfg.schuleAb)}, mit Ganztag. ${uhr('schule')}`) : ''}${z('Ferien', `Nordrhein-Westfalen, bis ${P.datum(ferien.at(-1).to)}`)}${z('Urlaub', PERS.map(p => `${esc(nm(p))} ${zahl(cfg.urlaub[p], 'Tag', 'Tage')} im Jahr`).join(', '))}${z('Arbeit', PERS.map(p => `${esc(nm(p))} ${werktage(cfg.arbeitstage[p])}`).join(', '))}${D.zu.slice().sort((x, y) => x.from < y.from ? -1 : 1).map(x => z('Zu', `${esc(x.label)}: ${P.mitJahr(x.from, x.to)}`)).join('')}${cfg.quelle ? z('Grundplan', `Wie im ${esc(cfg.quelle)}`) : ''}</ul>
  <div class="reihe" style="margin-top:14px"><button class="btn" data-act="sichern">Alle Daten kopieren</button></div></section></div>`;
}

/* ---------- Mitteilungen und Geräte, nur in der eigenständigen Fassung ---------- */
function vGeraete() {
  const an = esc(du()), l = heim.geraete(), dein = esc((l.find(g => g.dieses) || {}).name || 'Gerät'), kn = (akt, t, v = '', art = '') => `<button class="btn ${art}" data-act="${akt}" data-v="${esc(v)}">${t}</button>`;
  const [satz, knopf] = {
    an: [`Dein ${dein} meldet sich, wenn ${an} etwas vorschlägt oder dir antwortet.`, kn('pushaus', 'Ausschalten')], aus: [`Soll sich dein ${dein} melden, wenn ${an} etwas vorschlägt oder dir antwortet?`, kn('pushan', 'Mitteilungen einschalten', '', 'voll')],
    gesperrt: ['Mitteilungen sind auf diesem Gerät gesperrt. In den Einstellungen des Geräts kannst du sie wieder erlauben.', ''], startbildschirm: ['Auf dem iPhone geht das, sobald der Kalender auf deinem Startbildschirm liegt.', kn('startbildschirm', 'So geht das')], nie: ['Dieser Browser kann keine Mitteilungen zeigen.', '']
  }[heim.push()];
  return `<section id="mitteilungen"><h2>Mitteilungen</h2><p style="margin:6px 0 12px">${satz}</p>${knopf}</section>
  <section id="geraete"><h2>Geräte</h2><p style="margin-top:6px">Hier ist der Kalender angemeldet. Ist ein Handy weg, melde es ab. Dann ist dort nichts mehr zu sehen. Steht überall dieselbe Version, seid ihr beide auf dem neuesten Stand.</p>
  <ul class="fakten geraete">${l.map(g => `<li><div><b>${esc(nm(g.person))}</b><span class="mut">${esc(g.name)}${g.dieses ? ', dieses Gerät' : g.zuletzt ? `, zuletzt am ${zeit(g.zuletzt)}` : ''}${fassung(g)}</span></div>${ich === 'a' || g.person === ich ? kn('geraetweg', 'Abmelden', g.id) : ''}</li>`).join('')}</ul>
  <div class="reihe" style="margin-top:12px">${ich === 'a' ? kn('einladen', `${an} einladen`, 'b') : ''}${kn('einladen', 'Weiteres Gerät verbinden', ich)}</div></section>`;
}
// So lässt sich nachsehen, ob beide mit derselben Version arbeiten
const fassung = g => { const n = g.dieses ? heim.version : g.version, neu = Math.max(heim.version, ...heim.geraete().map(x => x.version || 0)); return !n ? '' : `, Version ${n}${n < neu ? '. Die neue kommt beim nächsten Öffnen von selbst.' : ''}`; };
const einladung = s => s.fuer === ich ? `Betreuungskalender: ${s.link}\nMein Code: ${heim.vier(s.code)}` : `Hallo ${nm(s.fuer)}, hier ist unser Betreuungskalender:\n${s.link}\n\nÖffne den Link auf deinem Handy. Dort steht, wie es weitergeht. Dein Code ist ${heim.vier(s.code)}. Er gilt sieben Tage und nur für ein Gerät.`;
function sEinladen(s) {
  const eigen = s.fuer === ich, titel = eigen ? 'Weiteres Gerät verbinden' : `${nm(s.fuer)} einladen`;
  if (!s.code) return [titel, `<p role="status">${s.hakt ? 'Das hat gerade nicht geklappt.' : 'Einen Moment …'}</p>`, s.hakt ? `<button class="btn voll" data-act="einladen" data-v="${s.fuer}">Noch einmal versuchen</button>` : ''];
  return [titel, `<p>${eigen ? 'Öffne diesen Link auf deinem anderen Gerät.' : `Schick ${esc(nm(s.fuer))} diese Einladung, zum Beispiel als Nachricht.`} Der Code darin gilt sieben Tage und nur für ein Gerät.</p>${heim.bloecke(s.code)}<p class="adresse">${esc(s.link)}</p>`,
    `${navigator.share ? '<button class="btn voll" data-act="einladungteilen">Einladung teilen</button>' : ''}<button class="btn${navigator.share ? '' : ' voll'}" data-act="einladungtext">Einladung kopieren</button>`];
}

/* ---------- Fenster ---------- */
function fenster(s) { U.sheet = s; zeichneSheet(true); merke(); }
function schliesse() { U.sheet = null; if ($('#sheet').open) $('#sheet').close(); merke(); zeichne(); }
const tippt = () => { const a = document.activeElement; return !!a && $('#sheet').contains(a) && /INPUT|TEXTAREA/.test(a.tagName); };
function zeichneSheet(auf, sofort) { // sofort = auch, während jemand tippt
  const el = $('#sheet'), s = U.sheet; if (!s || (!auf && !sofort && tippt())) return;
  const alt = el.querySelector('.sb'), top = auf || !alt ? 0 : alt.scrollTop, [titel, koerper, fussleiste] = { notiz: sNotiz, spiel: sSpiel, rhythmus: sRhythmus, schicken: sSchicken, komm: sKomm, nein: sNein, ferien: sFerien, einladen: sEinladen, arbeit: sArbeit, datei: sDatei }[s.typ](s);
  const html = `<div class="st"><h2 id="sheet-titel">${esc(titel)}</h2><button class="btn" data-act="zu">Schließen</button></div><div class="sb">${koerper}</div><div class="sf">${fussleiste}</div>`;
  if (auf) { el.innerHTML = html; gemalt.set(el, html); } else male(el, html); // Ein neues Fenster fängt leer an, sonst bleibt stehen, was gleich ist
  el.querySelectorAll('[data-feld]').forEach(f => { const v = s.f && s.f[f.dataset.feld]; if (v != null && f.value !== v) f.value = v; });
  if (!el.open) el.showModal();
  el.querySelector('.sb').scrollTop = top; zeigeFrage();
}
const sNotiz = s => [`Notiz zum ${P.vonBis(s.s, s.s)}`, `<p>Ihr seht sie beide.</p><label for="f-text">Was ist wichtig?</label><textarea id="f-text" data-feld="text" maxlength="600" placeholder="Zum Beispiel: Oma holt um 14 Uhr ab, Turnbeutel mitnehmen"></textarea>`, '<button class="btn voll" data-act="notizneu">Notiz speichern</button>'];
function sRhythmus(s) {
  return ['Selbst zusammenstellen', `<p>Diese ${wochenzahl(s.pat)} Wochen wiederholen sich. Tippe auf einen Tag, um ihn zu ändern.</p>${muster(s.pat, 'patt')}
  <div class="reihe zwei"><button class="btn" data-act="drehen">Personen tauschen</button><button class="btn" data-act="schieben">${s.pat.length > 14 ? 'Eine Woche später' : 'Wochen tauschen'}</button></div>
  <label for="f-from">Ab wann? <small>Die erste Woche beginnt am Montag davor.</small></label><input id="f-from" type="date" data-feld="from">`, '<button class="btn voll" data-act="rhythmusneu">Übernehmen</button>'];
}
function sSchicken() {
  const an = esc(du()), n = anzahl();
  return ['Dein Vorschlag', `<p>${einig() ? 'Das möchtest du ändern:' : n ? 'Du schlägst den ganzen Plan vor, mit diesen Änderungen:' : 'Du schlägst den ganzen Plan vor, so wie er im Entwurf steht.'}</p>${zeilen(W.r, wunschGruppen(), true)}${dazu().length ? `<p style="margin-top:12px">Das kommt zu deinem Vorschlag dazu, der schon bei ${an} liegt.</p>` : ''}<p style="margin-top:12px"><b>Abgemacht ist es erst, wenn ${an} Ja sagt.</b></p>
  <label for="f-msg">Nachricht dazu <small>Wenn du magst</small></label><textarea id="f-msg" data-feld="msg" maxlength="600" placeholder="Schau mal, ob das für dich passt."></textarea>`, `${n || W.re ? '<button class="btn" data-act="leeren">Alles verwerfen</button>' : ''}<button class="btn voll" data-act="abschicken"${n || !einig() ? '' : ' disabled'}>An ${an} schicken</button>`];
}
const sNein = s => ['Passt nicht', `<p><b>${esc((D.vor.find(p => p.id === s.id) || {}).title)}</b></p><label for="f-grund">Warum? <small>Wenn du magst. Es hilft für den nächsten Vorschlag.</small></label><textarea id="f-grund" data-feld="grund" maxlength="600"></textarea>`, `<button class="btn" data-act="gegen" data-v="${esc(s.id)}">Lieber etwas ändern</button><button class="btn voll" data-act="neinja">Passt nicht</button>`];
const sKomm = s => ['Antworten', `<p><b>${esc((D.vor.find(p => p.id === s.id) || {}).title)}</b></p>${kommentare(s.id).map(sprechblase).join('')}<label for="f-text">Deine Antwort</label><textarea id="f-text" data-feld="text" maxlength="1000"></textarea>`, '<button class="btn voll" data-act="kommneu">Senden</button>'];

/* ---------- Ferien aktualisieren ----------
   In Claude sucht Claude im Netz nach den amtlichen Terminen, sonst kommen sie aus einer offenen Schnittstelle. In der Frage steht nichts über die Familie. Was zurückkommt, wird geprüft, gezeigt und
   erst nach „Übernehmen“ gespeichert. Der Vorschlag für die Lücken entsteht ohne Netz nach festen Regeln (plan.js) und landet im Wunschplan. */
const FRAGE = heute => `Suche im Internet die amtlich veröffentlichten Schulferien für Nordrhein-Westfalen, möglichst auf schulministerium.nrw, bass.schule.nrw oder kmk.org. Heute ist der ${P.datum(heute)}. Nenne alle veröffentlichten Ferien ab heute, so weit in die Zukunft wie bekannt. Nimm nur Termine, die du in einer Quelle gefunden hast. Schätze oder berechne nichts. Antworte nur mit JSON in dieser Form: {"ferien":[{"art":"herbst","von":"2029-10-15","bis":"2029-10-27"}],"quellen":["https://..."]}. art ist eins von: ostern, pfingsten, sommer, herbst, weihnachten. von und bis sind der erste und der letzte Ferientag.`;
async function sucheFerien(s) {
  let erg = { neu: [], anders: [], quellen: [], fehler: true };
  try {
    const frage = async () => { if (heim) return heim.ferien(P.today()); const sample = await claude.use('sample'); return sample && (await sample.limits()).webSearch ? sample.json(FRAGE(P.today()), { webSearch: true, cache: false }) : null; }, x = await frage();
    if (Array.isArray(x?.ferien) && x.ferien.length) erg = { ...P.pruefeFerien(x.ferien, cfg, P.today()), quellen: (Array.isArray(x.quellen) ? x.quellen : []).filter(q => typeof q === 'string' && /^https:\/\/[a-z0-9.-]+(\/|$)/i.test(q)).slice(0, 4) };
  } catch (e) { console.warn('Suche nach Ferien', e); }
  if (U.sheet !== s) return; s.erg = erg; zeichneSheet(true); merke();
}
const jahrAb = () => { const h = P.today(), st = meiner.start(), von = st > h ? st : h; return [von, P.add(von, 365)]; };
// Der Vorschlag mit den gefundenen Terminen: d = die Tage, gr = in Worten, frei = bewusst offene Zeiten
function ratschlag(erg) {
  const liste = [...(D.ferien?.liste || []).filter(f => ![...erg.neu, ...erg.anders].some(x => x.id === f.id)), ...erg.neu, ...erg.anders], c = { ...cfg, ferien: liste }, [von, bis] = jahrAb();
  const bau = d => P.plan(c, [...eigene, W, { d }], D.zu), d = P.vorschlag(bau, c, von, bis), da = bau(d), frei = [];
  for (const s of P.range(von, bis)) if (da.night(s) === 'offen') { const x = frei.at(-1); if (x && P.add(x[1], 1) === s) x[1] = s; else frei.push([s, s]); }
  return { liste, d, gr: P.gruppen(d, bau({}), da), frei, bis };
}
function sFerien(s) {
  if (!s.erg) return ['Ferien aktualisieren', '<p role="status">Die App sucht im Internet nach neuen Ferienterminen für Nordrhein-Westfalen. Das kann einen Moment dauern.</p><div class="sucht" aria-hidden="true"><i class="a"></i><i class="b"></i><i class="z"></i></div>', ''];
  const { neu, anders, quellen, fehler } = s.erg, v = ratschlag(s.erg), wann = f => P.mitJahr(f.from, f.to), alt = id => ferien.find(f => f.id === id), etwas = neu.length || anders.length;
  const termine = etwas ? `<ul class="azs">${neu.map(f => `<li class="az"><p>${esc(f.name)}</p><span>${wann(f)}</span></li>`).join('')}${anders.map(f => `<li class="az"><p>${esc(f.name)}</p><span>${wann(f)}, bisher ${wann(alt(f.id))}</span></li>`).join('')}</ul><p style="margin-top:8px">Bitte vergleiche die Termine kurz mit der Quelle.</p>`
    : `<p>${fehler ? 'Die Suche hat gerade nicht geklappt. Du kannst es später noch einmal versuchen.' : 'Es gibt keine neuen Termine.'} Der Kalender kennt die Ferien bis ${P.datum(ferien.at(-1).to)}.</p>`;
  return ['Ferien aktualisieren', `<h3>${etwas ? 'Neue Ferientermine' : 'Ferientermine'}</h3>${termine}${quellen.length ? `<p class="mut" style="margin-top:8px">Quelle: ${quellen.map(q => `<a href="${esc(q)}" target="_blank" rel="noopener noreferrer">${esc(new URL(q).hostname)}</a>`).join(', ')}</p>` : ''}
  <h3 style="margin-top:22px">Vorschlag bis ${P.datum(v.bis)}</h3>${v.gr.length ? `<p>So könntet ihr die Lücken füllen. Was schon verteilt ist, bleibt.</p>${zeilen(null, v.gr)}<p style="margin-top:10px">Das kommt in deinen Wunschplan. Dort kannst du alles noch ändern, bevor du es an ${esc(du())} schickst.</p>` : '<p>In den Ferien ist schon alles verteilt.</p>'}
  ${v.frei.length ? `<p class="mut" style="margin-top:10px">Bewusst offen, zum gemeinsamen Planen: ${v.frei.map(([a, b]) => P.mitJahr(a, b)).join(', ')}.</p>` : ''}`,
    etwas || v.gr.length ? '<button class="btn voll" data-act="ferienja">Übernehmen</button>' : '<button class="btn voll" data-act="zu">Fertig</button>'];
}

/* ---------- Speichern ---------- */
let tt; const sag = t => { const e = $('#toast'); e.textContent = t; try { e.hidePopover(); e.showPopover(); } catch { } e.classList.add('an'); clearTimeout(tt); tt = setTimeout(() => { e.classList.remove('an'); try { e.hidePopover(); } catch { } }, 3600); };
const FEHLER = { invalid_argument: 'Nicht gespeichert: Du brauchst eine Einladung als Editor.', quota_exceeded: 'Nicht gespeichert: Der Speicher ist voll.', offline: 'Nicht gespeichert: Gerade gibt es keine Verbindung.', geaendert: 'Das wurde gerade geändert. Schau es dir bitte noch einmal an.' };
let laeuft = false;
async function tu(f, ok) { // Immer nur ein Speichervorgang, Fehler werden sichtbar
  if (laeuft) return false; if (!db || !uid) { sag('Speichern geht nur angemeldet und mit Einladung.'); return false; }
  laeuft = true;
  try { await f(); if (ok) sag(ok); return true; }
  catch (e) { console.warn(e); sag(FEHLER[e?.code] || 'Nicht gespeichert. Bitte versuche es noch einmal.'); return false; }
  finally { laeuft = false; }
}
const vDoc = v => db.doc('vorschlaege/' + v), wDoc = () => db.doc(`data/users/${uid}/wunsch`), aDoc = () => db.doc(`data/users/${uid}/arbeit`), merkeDir = x => db.doc(`data/users/${uid}/stand`).set({ ...D.merker, ...x });

// Der Wunschplan speichert sich nach jeder Änderung selbst. Kommt währenddessen die nächste, folgt sie gleich danach.
function setze(f) { const w = klon(W), alt = klon(W); f(w); U.w = w; rechne(); U.w = klon(W); if (JSON.stringify(W) !== JSON.stringify(alt)) U.zurueck = [...U.zurueck.slice(-29), alt]; zeichne(); merke(); sichere(); }
let sichert = null;
function sichere() {
  return sichert ||= (async () => {
    try { while (U.w && db && uid) { const w = U.w, x = Object.keys(w.d).length || w.r || w.re ? { ...klon(w), at: Date.now() } : null; if (x) await wDoc().set(x); else if (D.wunsch) await wDoc().delete(); D.wunsch = x; hakt = false; if (U.w === w) U.w = null; } }
    catch (e) { console.warn(e); hakt = true; setTimeout(sichere, 4000); }
    finally { sichert = null; leiste(); merke(); }
  })();
}
async function leere() { U.zurueck = []; U.w = { r: null, d: {}, re: null }; rechne(); await (sichert || 0); await sichere(); zeichne(); }

// Solange nichts abgemacht ist, geht es um den ganzen Plan. Dann gibt es von jeder Person nur einen offenen Vorschlag: Neues kommt dazu.
const dazu = () => einig() ? [] : meine().filter(p => p.id !== W.re);
async function sende(msg) {
  const ganz = !einig(), re = W.re && D.vor.find(p => p.id === W.re && p.status === 'offen'), fremder = re && re.by !== ich ? re : null, meins = [...(re && !fremder ? [re] : []), ...dazu()], w = { r: null, d: {} };
  for (const p of [...dazu(), W]) { if (p.r) w.r = p.r; rein(w, p.d || {}); }
  const vorher = w.r ? mach([...ja, { r: w.r }]) : gilt; w.d = P.unterschied(w.d, vorher); const gr = P.gruppen(w.d, vorher, mach([...ja, w]));
  await vDoc(meins.length ? meins[0].id : id()).set({ kind: 'wunsch', title: P.titel(w, gr, ganz), ...(w.r ? { r: w.r } : {}), d: w.d, zeilen: klon(gr), msg, by: ich, status: 'offen', at: Date.now(), ...(ganz ? { ganz: true } : {}), ...(fremder ? { re: fremder.id } : {}) });
  for (const p of [...meins.slice(1), ...(fremder ? [fremder] : [])]) await vDoc(p.id).update({ status: 'ersetzt', decidedAt: Date.now(), decidedBy: ich });
  await leere();
}
async function entscheide(v, status, mehr) {
  const hier = D.vor.find(p => p.id === v), st = await vDoc(v).get(); // hier = was auf dem Bildschirm stand. Die andere Person kann ihn in der Zwischenzeit zurückgezogen oder geändert haben.
  if (!st.exists || st.data().status !== 'offen') { sag('Dieser Vorschlag ist nicht mehr offen.'); return false; }
  if (!hier || st.data().at !== hier.at) { sag('Dieser Vorschlag wurde gerade geändert. Schau ihn dir bitte noch einmal an.'); return false; }
  await vDoc(v).update({ status, decidedAt: Date.now(), decidedBy: ich, ...mehr }); return true;
}
const kopiere = async (t, ok) => { try { await navigator.clipboard.writeText(t); sag(ok); } catch { sag('Kopieren wurde vom Browser nicht erlaubt.'); } };

/* ---------- Was Knöpfe tun ---------- */
const rein = (w, d) => { for (const s in d) w.d[s] = { ...w.d[s], ...d[s] }; };
const zeitraum = () => [U.tage.von, U.tage.bis];
const halte = (el, f) => fest(`#karte [data-act="${el.dataset.act}"][data-v="${el.dataset.v ?? ''}"]`, f, true);
const stelle = () => `.tag[data-v="${U.tage.bis}"]`;
const ohneProbe = () => { if (U.probe) { U.probe = ''; U.tage = null; rechne(); } }; // Die Vorschau gibt es nur im Kalender
const AKT = {
  tab: v => { const m = $('#main'), alt = U.tab; if (alt === 'ferien') U.y = m.scrollTop; ohneProbe(); U.tab = v; U.wahl = []; zeichne(); m.scrollTop = v === 'ferien' && alt !== v ? U.y : 0; if (v === 'vorschlaege') gesehen(); }, // Die Ferien sind lang: Wer zurückkommt, ist wieder an derselben Stelle
  monat: v => { const [y, m] = U.monat.split('-').map(Number); U.monat = P.iso(Date.UTC(y, m - 1 + +v, 1)).slice(0, 7); U.gewaehlt = true; if (U.tage && !U.tage.mehr) U.tage = null; zeichne(); },
  heute: () => { const h = P.today(); fest(`.tag[data-v="${h}"]`, () => { U.monat = h.slice(0, 7); U.gewaehlt = true; U.tage = { von: h, bis: h }; zeichne(); }); },
  tag: v => fest(`.tag[data-v="${v}"]`, () => {
    const t = U.tage; if (t && t.mehr) { const [von, bis] = [t.von, v].sort(); U.tage = { von, bis }; } else U.tage = t && t.von === v && t.bis === v ? null : { von: v, bis: v };
    zeichne();
  }),
  mo: (v, el) => { U.mo = v === '1' || v === '-1' ? P.add(dichAb(), 7 * v) : v || ''; zeichne(); if (el.closest('.wr') || !v) $('#main').scrollTop = 0; },
  mehrere: () => fest(stelle(), () => { U.tage.mehr = true; zeichne(); }),
  zuklappen: () => fest(stelle(), () => { U.tage = null; zeichne(); }),
  gib: (p, el) => halte(el, () => { const [von, bis] = zeitraum(), d = {}; for (const s of P.range(von, bis)) { const x = meiner.day(s); d[s] = { n: p, ...(x.c && x.c === x.n || x.n === 'offen' || p === 'z' && x.grund ? { c: p } : {}) }; } setze(w => rein(w, d)); }), // Im Urlaub und an offenen Tagen ist auch am Tag da, wer die Nacht übernimmt
  ohnekita: (v, el) => { const [von, bis] = zeitraum(), d = {}; for (const s of P.range(von, bis)) { const x = meiner.day(s); if (x.ort === 'kita' && x.art !== 'frei' && !x.grund) d[s] = { c: el.checked ? x.n : '' }; } setze(w => rein(w, d)); },
  amtag: (c, el) => halte(el, () => { const [von, bis] = zeitraum(), d = {}; for (const s of P.range(von, bis)) { const x = meiner.day(s); if (x.grund && x.art !== 'frei') d[s] = { c, ...(P.oma(x.n) && x.n !== c ? { n: meiner.rhythmus(s) } : {}) }; } setze(w => rein(w, d)); }),
  zuruecknehmen: () => fest(stelle(), () => { const [von, bis] = zeitraum(); setze(w => { for (const s of P.range(von, bis)) delete w.d[s]; }); }),
  waehle: s => {
    U.wahl = U.wahl.includes(s) ? U.wahl.filter(x => x !== s) : [...U.wahl, s].sort(); zeichne();
    const m = $('#main'), k = m.querySelector(`[data-act="waehle"][data-v="${s}"]`), zuviel = k ? k.getBoundingClientRect().bottom + 12 - m.getBoundingClientRect().bottom : 0; if (zuviel > 0) m.scrollTop += zuviel; // Die Leiste mit den Namen darf den Tag nicht verdecken
  },
  abwaehlen: () => { U.wahl = []; zeichne(); },
  auch: v => { const a = abschnitt(U.wahl[0]); U.wahl = P.range(a.von, a.bis).filter(s => v === 'woche' || P.dow(s) < 5); zeichne(); },
  belege: w => { const tage = U.wahl, d = P.belege(tage, w, meiner, gilt); U.wahl = []; setze(x => rein(x, d)); const satz = urlaubFehlt(tage); if (satz) sag(satz); },
  rueck: () => { const w = U.zurueck.at(-1); if (!w) return; U.zurueck = U.zurueck.slice(0, -1); U.w = klon(w); rechne(); U.w = klon(W); zeichne(); merke(); sichere(); },
  zuferien: v => { ohneProbe(); U.tab = 'ferien'; U.wahl = []; zeichne(); const el = document.getElementById('f-' + v), zu = el && el.closest('details'); if (zu) zu.open = true; $('#main').scrollTop = 0; if (el) $('#main').scrollTop = el.getBoundingClientRect().top - $('#main').getBoundingClientRect().top - 12; },
  raus: (v, el) => { setze(w => { if (v === 'r') w.r = null; else { for (const s of P.range(v, el.dataset.bis)) delete w.d[s]; rein(w, P.abends([P.add(v, -1)], mach([...eigene, w]))); } }); if (anzahl()) zeichneSheet(true); else schliesse(); },
  leeren: (v, el) => sicher(el, async () => { if (await tu(leere, 'Alles verworfen.')) schliesse(); }),
  schicken: () => { const alt = D.vor.find(p => p.id === W.re && p.by === ich) || dazu()[0]; fenster({ typ: 'schicken', f: { msg: alt ? alt.msg : '' } }); },
  abschicken: async () => { if (await tu(() => sende((U.sheet.f.msg || '').trim()), `An ${du()} geschickt. ${heim?.anderePush() ? 'Die Mitteilung ist unterwegs.' : 'Sag kurz Bescheid.'}`)) schliesse(); }, // Danach geht es dort weiter, wo man gerade war
  takte: () => fenster({ typ: 'spiel', pat: U.probe || W.r?.pat || gang(gilt), tag: 0 }),
  takt: k => spiele(s => { s.pat = taktFuer(k); s.tag = 0; }),
  spiel: () => spiele(s => { if (s.tag > 26) s.tag = 0; s.spielt = !s.spielt; }, true),
  schritt: v => spiele(s => { s.tag = Math.min(27, Math.max(0, s.tag + +v)); }), spieltag: v => spiele(s => { s.tag = +v; }),
  spieltausch: () => spiele(s => { s.pat = P.tausche(s.pat); }, true), spaeter: () => spiele(s => { s.pat = P.schieb(s.pat, 1); }, true),
  probe: () => { U.probe = U.sheet.pat; U.tab = 'kalender'; U.tage = null; const ab = rhythmusAb().slice(0, 7); if (U.monat < ab) { U.monat = ab; U.gewaehlt = true; } rechne(); schliesse(); $('#main').scrollTop = 0; },
  probetausch: () => { U.probe = P.tausche(U.probe); rechne(); zeichne(); },
  probeweg: () => { ohneProbe(); zeichne(); },
  probeja: () => { const pat = U.probe, from = rhythmusAb(); ohneProbe(); setze(w => { w.r = { from, pat }; }); sag(`Übernommen in deinen Wunschplan, ab ${P.datum(from)}.`); },
  rhythmus: () => { const from = rhythmusAb(), pat = U.sheet?.typ === 'spiel' ? U.sheet.pat : gang(meiner, from); ohneProbe(); fenster({ typ: 'rhythmus', pat, f: { from } }); zeichne(); },
  patt: v => { const p = [...U.sheet.pat]; p[v] = andere(p[v]); U.sheet.pat = p.join(''); zeichneSheet(); },
  drehen: () => { U.sheet.pat = P.tausche(U.sheet.pat); zeichneSheet(); }, schieben: () => { U.sheet.pat = P.schieb(U.sheet.pat, 7); zeichneSheet(); },
  rhythmusneu: () => { const { pat, f: { from } } = U.sheet; if (!from) return sag('Bitte wähle, ab wann es gilt.'); setze(w => { w.r = { from, pat }; }); U.tab = 'kalender'; U.tage = null; U.monat = from.slice(0, 7); U.gewaehlt = true; schliesse(); $('#main').scrollTop = 0; },
  zu: () => schliesse(),
  gegen: (v, el) => { // Vorschlag in den eigenen Wunschplan holen, um etwas daran zu ändern
    const p = D.vor.find(x => x.id === v), lade = () => {
      if (W.re !== v) setze(w => { w.r = p.r || null; w.d = klon(p.d || {}); w.re = v; });
      const s = [p.r && p.r.from, ...Object.keys(p.d || {})].filter(Boolean).sort()[0], f = s && !p.r && ferien.find(f => P.abschnitte(f).some(a => a.von <= s && s <= a.bis));
      U.tage = null; U.wahl = []; if (f) { schliesse(); AKT.zuferien(f.id); } else { U.tab = 'kalender'; if (s) { U.monat = s.slice(0, 7); U.gewaehlt = true; } schliesse(); $('#main').scrollTop = 0; }
    };
    return anzahl() && W.re !== v ? sicher(el, lade, 'Das ersetzt deinen Wunschplan. Nochmal tippen') : lade();
  },
  ja: (v, el) => { const alles = D.vor.find(x => x.id === v).ganz && !einig(), f = () => tu(() => entscheide(v, 'angenommen').then(ok => ok && sag(alles ? 'Der ganze Plan ist jetzt abgemacht.' : 'Abgemacht. Der Kalender ist aktuell.'))); return alles ? sicher(el, f, 'Zum ganzen Plan Ja sagen? Nochmal tippen', () => (D.vor.find(x => x.id === v) || {}).at) : f(); },
  nein: v => fenster({ typ: 'nein', id: v, f: {} }),
  neinja: async () => { const s = U.sheet; if (await tu(() => entscheide(s.id, 'abgelehnt', { antwort: (s.f.grund || '').trim() }).then(ok => ok && sag(`${du()} sieht jetzt, dass es nicht passt.`)))) schliesse(); },
  zurueck: (v, el) => sicher(el, () => tu(() => entscheide(v, 'zurueck').then(ok => ok && sag('Zurückgezogen.')))),
  text: v => kopiere(`Hallo ${du()}, im Betreuungskalender liegt ein Vorschlag für dich: ${D.vor.find(x => x.id === v).title}. Schaust du bitte rein?`, 'Nachricht kopiert.'),
  komm: v => { fenster({ typ: 'komm', id: v, f: {} }); gesehen(); },
  kommneu: async () => { const s = U.sheet, text = (s.f.text || '').trim(); if (!text) return sag('Schreib zuerst etwas.'); if (await tu(() => db.doc('kommentare/' + id()).set({ p: s.id, by: ich, text, at: Date.now() }))) { s.f = {}; document.activeElement.blur(); zeichneSheet(true); } },
  ferien: () => { const s = { typ: 'ferien', f: {} }; fenster(s); sucheFerien(s); },
  ferienja: async () => {
    const { erg } = U.sheet, { liste, d, gr } = ratschlag(erg);
    if (erg.neu.length || erg.anders.length) { const x = { liste, quellen: erg.quellen, by: ich, at: Date.now() }; if (!await tu(() => db.doc('ferien/nrw').set(x))) return; D.ferien = x; rechne(); }
    if (gr.length) setze(w => rein(w, d));
    U.wahl = []; schliesse(); sag(gr.length ? 'Übernommen. Schau dir den Vorschlag in Ruhe an.' : 'Die Ferientermine sind aktuell.');
  },
  arbeit: () => fenster({ typ: 'arbeit', f: arbeitFelder() }),
  atag: v => { const f = U.sheet.f; f.tage = f.tage.includes(+v) ? f.tage.filter(i => i !== +v) : [...f.tage, +v].sort(); zeichneSheet(false, true); },
  arbeitja: async () => {
    const { f } = U.sheet, schlecht = f.tage.find(i => /^(Bitte|Das Ende)/.test(urteil(f, i))), kurz = t => P.stunden(P.min(t)); if (schlecht != null) return sag(`${P.WTL[schlecht]}: ${urteil(f, schlecht)}`);
    const x = { selbst: true, wege: wegeAus(f), buero: Object.fromEntries(f.tage.map(i => [i, [kurz(f['b' + i]), kurz(f['e' + i])]])), at: Date.now() }; if (await tu(() => aDoc().set(x), 'Gespeichert. Nur du siehst das.')) schliesse();
  },
  arbeitweg: (v, el) => sicher(el, async () => { if (await tu(() => aDoc().delete(), 'Gelöscht.')) schliesse(); }),
  datei: () => fenster({ typ: 'datei', f: { monate: 6, ohne: D.merker.datei?.weg === false } }), monate: v => { U.sheet.f.monate = +v; zeichneSheet(false, true); }, ohneweg: (v, el) => { U.sheet.f.ohne = !el.checked; zeichneSheet(false, true); },
  dateija: async () => {
    const w = begriffe(), x = dateiWahl(U.sheet.f), l = meineTermine(x), name = `${w.zeiten} ${x.von} bis ${x.bis}.ics`, datei = new File([P.kalenderdatei(l, { da: w.da, weg: w.weg, thema: w.zeiten }, Date.now())], name, { type: 'text/calendar' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [datei] })) { try { await navigator.share({ files: [datei] }); } catch { return; } } // Am Handy öffnet sich das Menü zum Teilen, zum Beispiel für eine E-Mail an sich selbst
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(datei); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    await tu(() => merkeDir({ datei: { ...x, summe: pruefsumme(l) } }), 'Datei gespeichert.');
  },
  einladen: fuer => { const s = { typ: 'einladen', fuer, f: {} }; fenster(s); heim.einladen(fuer).then(x => Object.assign(s, x), e => { console.warn(e); s.hakt = true; }).then(() => { if (U.sheet === s) { zeichneSheet(true); merke(); } }); },
  einladungtext: () => kopiere(einladung(U.sheet), 'Einladung kopiert.'), einladungteilen: () => navigator.share({ text: einladung(U.sheet) }).catch(() => {}),
  geraetweg: (v, el) => sicher(el, () => tu(() => heim.abmelden(v), 'Abgemeldet.')),
  pushan: () => tu(async () => { if (!await heim.pushAn()) zeichne(); }), pushaus: () => tu(() => heim.pushAus(), 'Mitteilungen sind aus.'), startbildschirm: () => tu(() => heim.startbildschirm()),
  notiz: () => fenster({ typ: 'notiz', s: zeitraum()[0], f: {} }),
  notizneu: async () => { const s = U.sheet, text = (s.f.text || '').trim(); if (!text) return sag('Schreib zuerst etwas.'); if (await tu(() => db.doc('notizen/' + id()).set({ date: s.s, by: ich, art: 'info', text, zeit: '', at: Date.now() }), 'Notiz gespeichert.')) schliesse(); },
  notizweg: (v, el) => sicher(el, () => tu(() => db.doc('notizen/' + v).delete(), 'Notiz gelöscht.')),
  sichern: () => kopiere(JSON.stringify({ stand: new Date().toISOString(), angaben: D.cfg, grundplan: D.basis, vorschlaege: D.vor, kommentare: D.kom, notizen: D.not, schliesstage: D.zu, ferien: D.ferien }, null, 1), 'Daten kopiert.')
};
// Was sich nicht einfach zurücknehmen lässt, braucht einen zweiten Tipp auf denselben Knopf.
// Die Rückfrage übersteht ein Neuzeichnen. Ändert sich, worum es geht (ob), fängt sie von vorn an.
let frage = null;
const frageKnopf = () => [...document.querySelectorAll(`[data-act="${frage.act}"]`)].find(b => b.dataset.v === frage.v);
function ohneFrage() { if (!frage) return; const b = frageKnopf(); if (b && b.dataset.alt) { b.textContent = b.dataset.alt; delete b.dataset.alt; } clearTimeout(frage.uhr); frage = null; }
function zeigeFrage() { if (frage && frage.ob() !== frage.stand) ohneFrage(); const b = frage && frageKnopf(); if (b && !b.dataset.alt) { b.dataset.alt = b.textContent; b.textContent = frage.text; } }
function sicher(el, f, text = 'Wirklich? Nochmal tippen', ob = () => '') {
  const { act, v } = el.dataset, schon = frage && frage.act === act && frage.v === v; ohneFrage(); if (schon) return f();
  frage = { act, v, text, ob, stand: ob(), uhr: setTimeout(ohneFrage, 3500) }; zeigeFrage();
}
let gz; function gesehen() { if (!uid || !D.kom.some(k => k.by !== ich && k.at > D.gesehen)) return; clearTimeout(gz); gz = setTimeout(() => merkeDir({ gesehen: Date.now() }).catch(() => {}), 2500); }

let schluck = false; // nach dem Ziehen folgt noch ein Klick, der nicht zählt
document.addEventListener('click', e => { if (schluck) { schluck = false; return; } const b = e.target.closest('[data-act]'); if (!b || b.disabled || b.type === 'checkbox') return; AKT[b.dataset.act](b.dataset.v, b); merke(); });
document.addEventListener('change', e => { const b = e.target; if (b.type === 'checkbox' && b.dataset.act) { AKT[b.dataset.act](b.dataset.v, b); merke(); } });
document.addEventListener('input', e => {
  const k = e.target.dataset.feld, s = U.sheet; if (!k || !s) return; (s.f = s.f || {})[k] = e.target.value;
  if (s.typ === 'arbeit') { if (/^[be]\d$/.test(k)) s.f.fest[k[1]] = true; else schlageVor(s.f); zeichneSheet(false, true); }
  merke();
});
document.addEventListener('focusout', e => { if (e.target.closest('#sheet') && !(e.relatedTarget && e.relatedTarget.closest('[data-act]'))) setTimeout(() => { if (wartet) neueDaten(); }, 60); });
$('#sheet').addEventListener('cancel', e => { e.preventDefault(); schliesse(); });
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') schliesse(); });

/* ---------- Ziehen mit der Maus: über mehrere Tage, im Kalender und unter „Ferien“ ---------- */
let zug = null;
document.addEventListener('pointerdown', e => { schluck = false; const t = !e.button && e.pointerType === 'mouse' && e.target.closest('.tag,.tg'); if (t) zug = { art: t.classList[0], von: t.dataset.v, bis: t.dataset.v }; });
const drin = (z, s) => { const [a, b] = [z.von, z.bis].sort(); return a <= s && s <= b; };
document.addEventListener('pointermove', e => {
  const t = zug && document.elementFromPoint(e.clientX, e.clientY)?.closest('.' + zug.art); if (!t || t.dataset.v === zug.bis) return; zug.bis = t.dataset.v;
  document.querySelectorAll('.' + zug.art).forEach(x => zug.art === 'tag' ? x.classList.toggle('an', drin(zug, x.dataset.v)) : x.setAttribute('aria-pressed', drin(zug, x.dataset.v)));
});
function losgelassen(e) {
  if (!zug) return; const z = zug; zug = null; if (z.von === z.bis || e.type !== 'pointerup') return;
  schluck = true; setTimeout(() => { schluck = false; }, 50); gemalt.delete($('#main')); const [von, bis] = [z.von, z.bis].sort();
  if (z.art === 'tag') fest(`.tag[data-v="${bis}"]`, () => { U.tage = { von, bis }; zeichne(); }); else { U.wahl = [...document.querySelectorAll('.tg')].map(x => x.dataset.v).filter(s => drin(z, s)); zeichne(); }
  merke();
}
document.addEventListener('pointerup', losgelassen); document.addEventListener('pointercancel', losgelassen);

let wartet = false;
function neueDaten() { // Ein Feld, in das gerade getippt wird, bleibt stehen; das Fenster zeigt neue Daten erst nach dem Verlassen des Feldes.
  rechne(); if (bereit && U.tage === undefined) { const h = P.today(), st = gilt.start(); U.tage = st && st <= h ? { von: h, bis: h } : null; } // Läuft der Plan, ist heute aufgeklappt
  zeichne(); wartet = tippt(); if (U.sheet && !wartet) zeichneSheet();
}
const merke = () => window.claude?.hot?.snapshot?.(() => klon(U));

async function start(alt) {
  let { oben, ...rest } = alt?.v === U.v ? alt : {}; U = { ...U, ...rest }; if (U.sheet?.typ === 'ferien' && !U.sheet.erg) U.sheet = null; if (U.sheet?.spielt) U.sheet.spielt = false; // eine laufende Suche übersteht keine neue Version, und die Figur bleibt stehen
  rechne(); zeichne();
  const uhr = setTimeout(() => { stand = bereit ? 'Gerade keine Verbindung. Der Stand kann veraltet sein.' : 'Keine Verbindung zu den gemeinsamen Daten. Die App versucht es weiter.'; zeichne(); }, 10000);
  if (!window.claude?.use) { stand = 'Diese Seite braucht Claude, um Daten zu speichern.'; clearTimeout(uhr); return zeichne(); }
  const [d, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  if (!d) { clearTimeout(uhr); stand = 'Bitte melde dich bei Claude an und öffne den Link aus deiner Einladung.'; return zeichne(); }
  uid = user ? await user.id() : null; ich = user && !(await user.isOwner()) ? 'b' : 'a';
  if (user && await user.canEdit() === false) { clearTimeout(uhr); stand = 'Du brauchst eine Einladung als Editor, damit du mitplanen kannst.'; return zeichne(); }
  db = d; if (U.w) sichere();
  const da = new Set(), soll = ['cfg', 'basis', 'vor', ...(uid ? ['wunsch'] : [])];
  const fertig = k => snap => {
    const echt = !snap.metadata.fromCache;
    if (echt) { da.add(k); if (soll.every(x => da.has(x))) { clearTimeout(uhr); stand = ''; } }
    if (k === 'cfg' || k === 'wunsch' || k === 'ferien' || k === 'arbeit') D[k] = snap.exists ? snap.data() : null;
    else if (k === 'merker') { D.merker = snap.exists ? snap.data() : {}; D.gesehen = D.merker.gesehen || 0; }
    else D[k] = snap.docs.map(x => ({ ...x.data(), id: x.id }));
    if (!bereit && (soll.every(x => da.has(x)) || (!echt && D.cfg && D.basis.length))) bereit = true;
    neueDaten(); if (bereit && oben) { const e = $('#main').querySelector(oben[0]); if (e) rolle(hoehe(e) - oben[1]); oben = null; } // nach einer neuen Fassung wieder an derselben Stelle
  };
  const weg = e => { clearTimeout(uhr); console.error(e); stand = 'Die Verbindung ist unterbrochen. Bitte lade die Seite neu.'; zeichne(); };
  db.doc('config/plan').onSnapshot(fertig('cfg'), weg); db.doc('ferien/nrw').onSnapshot(fertig('ferien'), weg);
  for (const [k, c] of [['basis', 'grundplan'], ['vor', 'vorschlaege'], ['kom', 'kommentare'], ['not', 'notizen'], ['zu', 'schliesstage']]) db.collection(c).onSnapshot(fertig(k), weg);
  if (uid) { db.doc(`data/users/${uid}/wunsch`).onSnapshot(fertig('wunsch'), weg); db.doc(`data/users/${uid}/stand`).onSnapshot(fertig('merker'), weg); db.doc(`data/users/${uid}/arbeit`).onSnapshot(fertig('arbeit'), weg); }
}
if (heim) { heim.stelle = () => { const e = anker(); return e && [`[data-act="${e.dataset.act}"][data-v="${e.dataset.v}"]`, hoehe(e)]; }; heim.beiNeuem = () => { if (bereit) neueDaten(); }; heim.beiZiel = t => { if (U.sheet && !tippt()) schliesse(); AKT.tab(t); }; } // beiZiel: Jemand hat auf eine Mitteilung getippt
const hot = window.claude?.hot; hot?.ready ? hot.ready(start) : start(hot?.data);
}
/* Fassung 575cef807c25 */
