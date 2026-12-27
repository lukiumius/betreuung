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
     data/users/<ich>/stand    bis wann ich Antworten gelesen habe
     data/users/<ich>/arbeit   meine Bürozeiten und Wege, nur für mich sichtbar. Claude trägt sie ein, die App liest sie nur. Ohne sie fehlt der Bereich „Für dich“ */
{
const P = Plan, heim = window.heim, $ = s => document.querySelector(s), PERS = ['a', 'b'], DREI = ['a', 'b', 'z'];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = { cfg: null, basis: [], vor: [], kom: [], not: [], zu: [], wunsch: null, ferien: null, arbeit: null, gesehen: 0 };
let db = null, uid = null, ich = 'a', bereit = false, stand = '', cfg = P.config();
/* Alles, was auf dem Bildschirm gerade eingestellt ist. Übersteht eine neue Version der Seite. v zählt hoch, wenn sich der Aufbau ändert, dann auch in web/heim.js.
   tage = aufgeklappte Tage im Kalender {von, bis, mehr}, woche = aufgeklappte Ferienwoche, teil = gewählte Tage darin, weg = was ich dort gelöscht habe, w = Wunschplan, solange er noch gespeichert wird,
   modell = Rhythmus, den jemand nur anschaut: Er liegt über dem Kalender und wird nirgends gespeichert, mo = Montag der Woche unter „Für dich“ */
let U = { v: 3, tab: 'kalender', monat: '', gewaehlt: false, woche: '', teil: null, weg: {}, mo: '', w: null, modell: '', sheet: null };

const nm = p => cfg.names[p] || '', beide = () => `${nm('a')} und ${nm('b')}`, kind = () => cfg.child;
const andere = p => p === 'a' ? 'b' : 'a', du = () => nm(andere(ich));
const wer = w => w === 'z' ? 'Zusammen' : w === 'g' ? 'Ganztag' : w === 'oa' ? cfg.omas.a : w === 'ob' ? cfg.omas.b : w === 'offen' || !w ? 'Noch offen' : nm(w);
const kurzname = w => P.oma(w) && wer(w).length > 7 ? 'Oma' : wer(w); // für enge Stellen
const farbe = w => ({ a: 'a', b: 'b', z: 'z', g: 'g', oa: 'o', ob: 'o', k: 'kita', w: 'kita' }[w] || 'offen');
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
  haus: '<path d="M3.500 11.500 12 4.500l8.500 7M6 10v9.500h12V10"/>', mond: '<path d="M17.200 11.900A8.200 8.200 0 1 1 10.900 2.200a6.200 6.200 0 1 0 6.300 9.700z"/><path class="stern" d="M20 1.2L21.5 3.8L24.4 4.4L22.4 6.6L22.7 9.5L20 8.3L17.3 9.5L17.6 6.6L15.6 4.4L18.5 3.8z"/><path class="stern" d="M27 10.1L28.1 12L30.3 12.5L28.8 14.2L29.1 16.4L27 15.5L24.9 16.4L25.2 14.2L23.7 12.5L25.9 12z"/>', ranzen: '<path d="M6 20V10a6 6 0 0 1 12 0v10zM9.500 3.500h5M9 14h6v3.500H9z"/>',
  torte: '<path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15.500q2 2 4 0t4 0 4 0 4 0M12 11V7.500M12 4.500v.1"/>', weg: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10.500 11v5M13.500 11v5"/>'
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
              Schaue ich mir ein anderes Modell an, gilt für die normalen Wochen solange dessen Rhythmus.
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
  meiner = mach([...eigene, U.modell ? { ...W, r: { from: rhythmusAb(), pat: U.modell } } : W]);
}
// Ein neuer Rhythmus beginnt mit dem Plan oder am nächsten Montag. Die zwei Wochen, die ab dann in einem Plan gelten:
const rhythmusAb = () => { const mo = P.monday(P.add(P.today(), 7)), st = gilt.start(); return W.r ? W.r.from : st > mo ? st : mo; };
const zweiWochen = (plan, from = rhythmusAb()) => P.range(P.monday(from), P.add(P.monday(from), 13)).map((s, i) => plan.rhythmus(s < from ? P.add(s, 14) : s) || P.MUSTER.fest.pat[i]).join('');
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
// Ein Zeitraum in einem Plan mit einem Wort. Für Ferienwochen zählt die Woche als Ganzes, für einzelne Tage die Nächte.
const wochenende = (plan, von, bis) => { const l = P.range(von, bis).filter(s => P.dow(s) > 4); return l.length ? plan.night(l[0]) : ''; };
const wochenwort = (plan, von, bis) => { const l = P.lies(von, bis, plan), we = wochenende(plan, von, bis); return P.oma(l.wer) && we && we !== l.wer && P.oma(plan.night(von)) ? `${wer(l.wer)}, am Wochenende ${wer(we)}` : l.wer === 'w' ? wieImmer(von, bis) : l.wer === '?' ? [...new Set(P.range(von, bis).map(s => wer(P.wer(plan.day(s)))))].join(', ') : wer(l.wer); };
const wieImmer = (von, bis) => P.range(von, bis).some(s => meiner.day(s).art !== 'frei' && meiner.day(s).ort === 'kita') ? 'Kita wie immer' : 'Wie immer';
const tagwort = (plan, von, bis, amTag) => [...new Set(P.range(von, bis).map(s => { const d = plan.day(s); return wer(amTag && d.art === 'betreuung' ? d.c : d.n); }))].join(', ');
const statt = () => einig() ? 'Abgemacht ist' : 'Im Entwurf steht';

/* ---------- Bereiche ---------- */
const TABS = [['kalender', 'Kalender', 'kalender'], ['dich', 'Für dich', 'uhr'], ['ferien', 'Ferien', 'sonne'], ['vorschlaege', 'Vorschläge', 'brief'], ['hilfe', 'Hilfe', 'hilfe']];
/* Nur neu zeichnen, was sich geändert hat: Sonst ginge ein Tipp verloren, der genau dazwischenkommt.
   Tastatur und Vorlese-Programm behalten ihre Stelle, Aufgeklapptes bleibt offen. */
const gemalt = new WeakMap();
function male(el, html) {
  if (gemalt.get(el) === html) return; gemalt.set(el, html);
  const a = document.activeElement, k = ['act', 'v'], alt = el.contains(a) && a.dataset.act ? k.map(x => a.dataset[x]) : null, auf = [...el.querySelectorAll('details')].map(x => [x.id, x.open]);
  el.innerHTML = html;
  auf.forEach(([x, o]) => { const d = x && el.querySelector('#' + x); if (d) d.open = o; });
  if (alt) [...el.querySelectorAll('[data-act]')].find(b => k.every((x, i) => b.dataset[x] === alt[i]))?.focus({ preventScroll: true });
}
function zeichne() {
  const z = antwort().length + D.vor.filter(p => kommNeu(p.id)).length, hier = U.tab === 'dich' && !D.arbeit ? 'kalender' : U.tab;
  male($('#tabs'), TABS.filter(([k]) => k !== 'dich' || D.arbeit).map(([k, t, b]) => `<button data-act="tab" data-v="${k}"${hier === k ? ' aria-current="page"' : ''}>${ic(b)}${t}${k === 'vorschlaege' && z ? `<span class="zahl" aria-label="${z} neu">${z}</span>` : ''}</button>`).join(''));
  male($('#main'), !bereit ? `<p class="leer">${esc(stand || 'Der Kalender wird geladen …')}</p>` : (stand ? `<p class="leer">${esc(stand)}</p>` : '') + { kalender: vKalender, dich: vDich, ferien: vFerien, vorschlaege: vVorschlaege, hilfe: vHilfe }[hier]());
  leiste(); zeigeFrage();
}
let hakt = false;
function leiste() {
  const b = $('#bar'), n = anzahl(); b.hidden = !bereit || (!U.modell && !n && (einig() || !W.re)); if (b.hidden) return;
  if (U.modell) return male(b, '<div><p role="status"><b>Nur zum Anschauen</b><br>Euer Plan bleibt, wie er ist</p><button class="btn" data-act="modellweg">Beenden</button></div>');
  male(b, `<div><p role="status"><b>Dein Wunschplan</b><br>${n ? zahl(n, 'Änderung', 'Änderungen') : 'So wie im Entwurf'}, ${!U.w ? 'gespeichert' : hakt ? 'noch nicht gespeichert' : 'wird gespeichert'}</p><button class="btn voll" data-act="schicken">Ansehen und schicken</button></div>`);
}
// Beim Auf- und Zuklappen bleibt die angetippte Stelle, wo sie ist. Danach rückt das Aufgeklappte ins Bild.
const ruhig = matchMedia('(prefers-reduced-motion:reduce)');
function fest(sel, f, nurHalten) {
  const m = $('#main'), oben = () => m.querySelector(sel)?.getBoundingClientRect().top, vorher = oben(); f();
  if (vorher != null && oben() != null) m.scrollTop += oben() - vorher;
  const k = $('#karte'); if (!k || nurHalten) return;
  const rand = m.getBoundingClientRect(), zuviel = k.getBoundingClientRect().bottom + 10 - rand.bottom, platz = (oben() ?? k.getBoundingClientRect().top) - rand.top - 6;
  if (zuviel > 0 && platz > 0) m.scrollBy({ top: Math.min(zuviel, platz), behavior: ruhig.matches ? 'auto' : 'smooth' });
  k.classList.add('frisch');
}

// Oben steht immer genau ein Satz: Was ist los, und was kann ich tun?
function hinweis() {
  if (U.modell) return vorschau();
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
  return `${hinweis()}<div class="inh schmal">${monat()}<div class="unten">${U.modell ? `<button class="btn voll" data-act="modellja">Als Wunsch übernehmen</button><p class="mut">An ${esc(du())} geht erst etwas, wenn du es schickst.</p>` : '<button class="btn" data-act="modelle">Andere Modelle ansehen</button>'}</div></div>`;
}
function monat() {
  const [y, m] = U.monat.split('-').map(Number), eins = `${U.monat}-01`, letzter = P.iso(Date.UTC(y, m, 0)), h = P.today(), t = U.tage, drin = s => s >= eins && s <= letzter, wochen = [];
  for (let mo = P.monday(eins); mo <= letzter; mo = P.add(mo, 7)) wochen.push(mo);
  const zelle = s => {
    if (!drin(s)) return '<span></span>';
    const d = tag(s), kl = kloetze(d), davor = kl.length > 1 && d.n !== 'z' ? kl[0].w : '', n = notizen(s).length, f = fremd(s, s).length, offen = d.offen && d.n !== 'offen', an = t && t.von <= s && s <= t.bis, [fest] = anlass(s);
    const was = `${P.lang(s)}: ${d.n === 'z' ? 'Abends zusammen' : d.n === 'offen' ? 'Noch offen' : d.n ? 'Abends bei ' + wer(d.n) : d.c === 'z' ? 'Zusammen' : 'Nicht geplant'}${U.modell && (d.stn || d.stc) ? ', anders als jetzt' : d.stn === 'neu' || d.stc === 'neu' ? ', dein Wunsch' : d.stn || d.stc ? ', dein Vorschlag' : ''}${davor ? `, davor ${davor === 'z' ? 'mit beiden' : 'bei ' + wer(davor)}` : ''}${fest ? ', ' + fest.name : ''}${d.ft ? ', ' + d.ft : ''}${d.ferien ? ', ' + d.ferien.name : ''}${offen ? ', Betreuung noch offen' : ''}${f ? `, Vorschlag von ${du()}` : ''}${n ? ', Notiz' : ''}`;
    return `<button class="tag${d.ferien ? ' fe' : ''}${d.ft ? ' ft' : ''}${d.ft || P.dow(s) === 6 ? ' rot' : ''}${an ? ' an' : ''}${s === h ? ' jetzt' : ''}" data-act="tag" data-v="${s}" aria-expanded="${!!an}" aria-label="${esc(was)}"><span class="nr">${+s.slice(8)}</span>${f ? ic('brief') : offen ? ic('frage') : fest ? ic(fest.art === 'einschulung' ? 'ranzen' : 'torte') : n ? ic('notiz') : ''}${kl.map(k => bauklotz(k.art, k.w, k.text, k.st)).join('')}</button>`;
  };
  const alle = P.range(eins, letzter).map(tag), arten = alle.map(kloetze), dazu = [...ferien.filter(f => f.from <= letzter && f.to >= eins).map(f => `<button data-act="zuferien" data-v="${f.id}">${bildchen(f)}<span class="link">${esc(f.name)}</span></button>`), ...alle.flatMap(d => anlass(d.s)).map(x => `<p>${malbild(x.art)}<span>${P.vonBis(x.s, x.s)}: ${esc(x.name)}</span></p>`),
    alle.some(d => d.ft) ? `<p><i class="ft"></i><span>${alle.filter(d => d.ft).map(d => `<span class="ganz">${P.vonBis(d.s, d.s)}: ${esc(d.ft)}</span>`).join(', ')}</span></p>` : '', alle.some(d => d.n && d.n !== 'offen') ? `<p>${ic('mond')}Hier schläft ${esc(kind())}</p>` : '', arten.some(l => l.length > 1) ? '<p><i class="zwei"></i>Zwei Namen: Erst oben, dann unten</p>' : '', alle.some(d => d.n === 'z') ? `<p><b>?</b>Wo ${esc(kind())} schläft, entscheiden beide spontan</p>` : '', alle.some(d => d.n === 'offen') ? '<p><i></i>Noch offen: Plant diese Tage zusammen</p>' : '',
    alle.some(d => d.stn || d.stc) ? `<p><i class="${ich} neu"></i>Gestrichelt: ${U.modell ? 'Anders als in eurem Plan' : 'Noch nicht abgemacht'}</p>` : '', alle.some(d => d.offen && d.n !== 'offen') ? `<p>${ic('frage')}Betreuung am Tag noch offen</p>` : '', alle.some(d => fremd(d.s, d.s).length) ? `<p>${ic('brief')}Vorschlag von ${esc(du())}</p>` : '', alle.some(d => notizen(d.s).length) ? `<p>${ic('notiz')}Notiz</p>` : ''].filter(Boolean);
  return `<div class="kopf"><button class="btn rund" data-act="monat" data-v="-1" aria-label="Voriger Monat">${ic('zurueck')}</button><div><h2>${P.MON[m - 1]} ${y}</h2><button class="heute" data-act="heute"><span class="btn">Heute</span></button></div><button class="btn rund" data-act="monat" data-v="1" aria-label="Nächster Monat">${ic('vor')}</button></div>
  <div class="kal"><div class="wt">${P.WT.map(w => `<span>${w}</span>`).join('')}</div>${wochen.map(mo => `<div class="wo">${P.range(mo, P.add(mo, 6)).map(zelle).join('')}</div>${t && drin(t.bis) && P.monday(t.bis) === mo ? tagkarte() : ''}`).join('')}</div>
  ${dazu.length ? `<div class="dazu">${dazu.join('')}</div>` : ''}${t ? '' : `<p class="tipp">Tippe auf einen Tag, wenn du mehr sehen${U.modell ? '' : ' oder etwas ändern'} möchtest.</p>`}`;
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
function tagkarte(t = U.tage) {
  const tage = P.range(t.von, t.bis).map(tag), ein = tage.length === 1, d = tage[0], h = P.today(), neu = tage.some(x => x.stn === 'neu' || x.stc === 'neu'), vor = !neu && tage.some(x => x.stn || x.stc);
  const name = ein ? `${t.von === h ? 'Heute, ' : ''}${P.lang(t.von)}` : `${P.vonBis(t.von, t.bis)}`, rahmen = i => `<div id="karte">${i}</div>`, worte = ein ? `${besonderes(d).map(([x, dazu]) => `<p class="besonders"><b>${esc(x)}</b>${dazu ? ' ' + esc(dazu) : ''}</p>`).join('')}<ul class="zt">${tagzeilen(d).map(([b, s]) => `<li>${ic(b)}<span>${esc(s)}</span></li>`).join('')}</ul>` : '';
  if (t.mehr) return rahmen(`${kartenkopf('Mehrere Tage ändern')}<p>Tippe jetzt im Kalender auf den letzten Tag. Der erste ist ${esc(P.lang(t.von))}.</p>`);
  const n = new Set(tage.map(x => x.n)), jetzt = n.size === 1 ? [...n][0] || (tage.every(x => x.c === 'z') ? 'z' : '') : '', nurTag = !tage.some(x => x.stn), pflege = tage.filter(x => x.grund && x.art !== 'frei'), c = new Set(pflege.map(x => x.c)), offen = pflege.some(x => !x.c && x.n !== 'offen');
  const kita = tage.filter(x => x.ort === 'kita' && x.art !== 'frei' && !x.grund), ganz = tage.every(x => x.n === 'offen' || (P.bei(x.c) ? x.c === x.n : x.art === 'frei')), ohne = kita.length && kita.every(x => P.person(x.c) && x.c === x.n);
  if (U.modell) return rahmen(`${kartenkopf(name)}${ein ? worte : `<p>${esc(kind())} wäre hier bei: <b>${esc(tagwort(meiner, t.von, t.bis))}</b></p>`}${neu || vor ? `<p class="lage">In eurem Plan: ${esc(tagwort(unter, t.von, t.bis, nurTag))}</p>` : ''}`);
  const lage = neu || vor ? `${neu ? '<b>Dein Wunsch.</b>' : `<b>Dein Vorschlag liegt bei ${esc(du())}.</b>`} ${statt()}: ${esc(tagwort(gilt, t.von, t.bis, nurTag))}` : jetzt === 'offen' ? '' : einig() ? `${ic('haken')}<b>Abgemacht</b>` : 'Entwurf, noch nicht abgemacht';
  return rahmen(`${kartenkopf(name)}${ein ? worte : `<p>${zahl(tage.length, 'Tag', 'Tage')}. ${jetzt === 'offen' ? 'Hier ist noch nichts vergeben. Plant diese Tage zusammen.' : `${esc(kind())} ist hier bei: <b>${esc(tagwort(meiner, t.von, t.bis))}</b>`}</p>`}
  ${ein ? notizen(t.von).map(n => `<div class="notiz">${n.zeit ? `<b>${esc(n.zeit)} Uhr:</b> ` : ''}${esc(n.text)}<small><span>${esc(nm(n.by))}, ${zeit(n.at)}</span>${n.by === ich ? `<button class="link" data-act="notizweg" data-v="${esc(n.id)}">Löschen</button>` : ''}</small></div>`).join('') : ''}
  ${lage && `<p class="lage">${lage}${neu ? ' <button class="link" data-act="zuruecknehmen">Zurücknehmen</button>' : ''}</p>`}${vorschlagHier(t.von, t.bis)}
  ${offen ? amTag(pflege, c, true) : ''}
  <p class="frage">Bei wem soll ${esc(kind())} sein?</p><div class="wahl drei">${DREI.map(p => klotz('gib', p, wer(p), p === jetzt)).join('')}</div>
  <p class="mut" style="margin-top:8px;font-size:16px">${ganz ? 'Das gilt für den ganzen Tag und die Nacht.' : ein && d.art === 'frei' ? 'Das gilt ab hier und für die Nacht.' : 'Das gilt ab dem Abholen, für die Nacht und das Bringen am nächsten Morgen.'}</p>
  ${!ein && kita.length ? `<label class="haken"><input type="checkbox" data-act="ohnekita"${ohne ? ' checked' : ''}${P.person(jetzt) ? '' : ' disabled'}><span>Urlaub: ${esc(kind())} geht an diesen Tagen nicht in die Kita</span></label>` : ''}
  ${pflege.length && !offen ? amTag(pflege, c, false) : ''}
  ${ein ? `<div class="reihe" style="margin-top:14px">${U.tab !== 'ferien' ? '<button class="btn" data-act="mehrere">Mehrere Tage</button>' : d.c ? `<button class="btn" data-act="loeschen">${ic('weg')}Löschen</button>` : ''}<button class="btn" data-act="notiz">Notiz schreiben</button></div>` : ''}`);
}
// Tage ohne Kita und Schule brauchen auch am Tag jemanden.
const amTag = (pflege, c, auf) => `<details id="amtag"${auf ? ' open' : ''}><summary>Wer passt am Tag auf?</summary><div class="wahl">${[...(pflege.some(x => x.ort !== 'kita') ? ['g'] : []), 'a', 'b', 'oa', 'ob', ''].map(w => klotz('amtag', w, wer(w), c.size === 1 && c.has(w))).join('')}</div></details>`;

/* ---------- Andere Modelle ----------
   Anschauen ändert nichts. Ferien, Feiertage und einzelne Tage bleiben auch in der Vorschau, wie sie sind. */
const taktwort = pat => { const t = P.takt(pat); return `${zahl(t.wechsel, 'Wechsel', 'Wechsel')} in zwei Wochen, höchstens ${zahl(t.laengste, 'Nacht', 'Nächte')} am Stück`; };
const vorschau = () => { const m = P.MUSTER[P.modell(U.modell)]; return `<div class="hinweis schau"><div><p><b>${m.kurz}: ${m.name}</b><br>${taktwort(U.modell)}.</p></div><div class="reihe"><button class="btn" data-act="modelle">Andere Modelle</button><button class="btn" data-act="modelltausch">Personen tauschen</button></div></div>`; };
function sModelle() {
  const jetzt = zweiWochen(gilt), eins = P.modell(jetzt), wunsch = W.r ? P.modell(W.r.pat) : '';
  return ['Andere Modelle', `<p>Alle Modelle teilen die Zeit zur Hälfte. Schau sie dir in Ruhe im Kalender an: Dabei ändert sich nichts. Ferien, Feiertage und einzelne Tage bleiben immer, wie sie sind.</p><p class="mut" style="margin-top:8px">Als Faustregel gilt: Je jünger das Kind, desto kürzer die Abstände.</p>
  ${Object.entries(P.MUSTER).map(([k, m]) => { const pat = k === eins ? jetzt : k === wunsch ? W.r.pat : P.passend(m.pat, jetzt), da = k === eins ? 'So ist euer Plan' : k === wunsch ? 'Dein Wunsch' : ''; return `<article class="modell"><div class="reihe"><h3>${m.kurz}</h3>${da ? `<span class="da">${ic('haken')}${da}</span>` : ''}</div><p>${m.name}</p>${muster(pat)}<p><b>${taktwort(pat)}</b></p><ul class="zt"><li>${ic('haken')}<span>${m.gut}</span></li><li>${ic('frage')}<span>${m.denk}</span></li></ul>${k === eins ? '' : `<button class="btn voll" data-act="modell" data-v="${pat}">Im Kalender ansehen</button>`}</article>`; }).join('')}`,
    '<button class="btn" data-act="rhythmus">Selbst zusammenstellen</button>'];
}

/* ---------- Für dich: Kind und Büro ----------
   Diesen Bereich gibt es nur für jemanden mit eingetragenen Arbeitszeiten. Die andere Person sieht davon nichts.
   Er rechnet mit demselben Plan wie der Kalender: Ändert sich der, ändert sich hier alles mit. */
const planAb = () => [P.today(), meiner.start()].sort()[1], dichAb = () => U.mo || P.monday(planAb()), dienst = s => { const d = meiner.day(s); return { d, ...P.dienst(d, ich, D.arbeit, cfg) }; };
const dieWoche = mo => P.range(mo, P.add(mo, 6)).map(dienst), std = l => P.stunden(l.reduce((n, x) => n + x.minuten, 0)), hausName = o => o === 'kita' ? 'die Kita' : 'die Schule', fremdeHand = o => o !== 'kita' && o !== 'schule';
// Wofür ist dieser Urlaubstag? Ferien, Schließtag, sonst die Überschrift aus dem Grundplan
const wofuer = s => { const d = meiner.day(s), t = anlass(s)[0]?.name || (d.ferien ? d.ferien.name.replace(/ \d{4}.*/, '') : d.grund || nachNr(D.basis).filter(x => x.d && x.d[s]).at(-1)?.title); return t ? ', ' + t : ''; };
function vDich() {
  if (!meiner.start()) return '<p class="leer">Noch kein Plan. Der Grundplan fehlt noch.</p>';
  const mo = dichAb(), so = P.add(mo, 6), l = dieWoche(mo), erste = P.monday(planAb()), wochen = Array.from({ length: 53 }, (_, i) => P.add(erste, 7 * i)), h = P.today(), zus = [...new Set(l.filter(x => x.d.ferien && x.d.art !== 'frei').map(x => x.d.ferien.name))].join(', ');
  const zu = [...new Set(l.filter(x => x.holt?.zu).map(x => `${esc(x.holt.zu)} Uhr macht ${hausName(x.ort)} zu`))], jahre = [0, 1, 2, 3].map(i => +planAb().slice(0, 4) + i).map(y => [y, P.urlaube(meiner, ich, cfg, `${y}-01-01`, `${y}-12-31`)]).filter(([, u]) => u.length);
  return `<div class="inh dich"><div>${naechstes()}
  <div class="kopf"><button class="btn rund" data-act="mo" data-v="-1" aria-label="Vorige Woche">${ic('zurueck')}</button><h2>${P.vonBis(mo, so, mo.slice(0, 7) !== so.slice(0, 7))} ${so.slice(0, 4)}</h2><button class="btn rund" data-act="mo" data-v="1" aria-label="Nächste Woche">${ic('vor')}</button></div>${zus ? `<p class="mut mitte">${esc(zus)}</p>` : ''}
  <div class="uhren" aria-hidden="true">${[8, 10, 12, 14, 16, 18].map(u => `<span style="left:${aufBahn(u * 60)}%">${u}</span>`).join('')}</div>
  <ol class="bahnen">${l.map(bahn).join('')}</ol>
  ${zu.length ? `<p class="legende"><i class="zu"></i>Um ${zu.join(', um ')}</p>` : ''}<p class="summe">Büro in dieser Woche: <b>${std(l)} Stunden</b></p>${U.mo && U.mo !== P.monday(planAb()) ? `<div class="mitte"><button class="btn" data-act="mo">${meiner.start() <= h ? 'Zurück zu heute' : 'Zurück zum Anfang'}</button></div>` : ''}</div>
  <section id="jahr"><h2>Das ganze Jahr</h2><p class="mut">Der Balken reicht vom Abholen bis zum Bringen: So lange ist ${esc(kind())} bei dir. Rechts stehen deine Bürostunden. Gelb sind Ferien, U ist ein einzelner Urlaubstag. Tippe auf eine Woche, um sie genauer zu sehen.</p>
  <div class="wkopf" aria-hidden="true"><span>Woche ab</span><span class="tage7">${P.WT.map(w => `<span>${w}</span>`).join('')}</span><span>Büro</span></div>
  ${wochen.map((w, i) => `${!i || w.slice(0, 4) !== wochen[i - 1].slice(0, 4) ? `<h3>${w.slice(0, 4)}</h3>` : ''}${wochenreihe(w, w === mo)}`).join('')}</section>
  <div class="rest">${jahre.length ? `<section id="urlaub"><h2>Dein Urlaub für ${esc(kind())}</h2><ul class="fakten">${jahre.map(([y, u]) => `<li><b>${y}</b><span>${u.map(x => `${P.vonBis(x.von, x.bis)}: ${zahl(x.tage, 'Tag', 'Tage')}${esc(wofuer(x.von))}`).join('<br>')}<br><span class="mut">Zusammen ${u.reduce((n, x) => n + x.tage, 0)} von ${cfg.urlaub[ich]} Tagen</span></span></li>`).join('')}</ul>${cfg.schuleAb ? '<p class="mut">Einzelne freie Tage der Schule kommen dazu, sobald sie feststehen.</p>' : ''}</section>` : ''}
  ${gerechnet()}</div></div>`;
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
const BAHN = [7 * 60, 19 * 60], aufBahn = m => (m - BAHN[0]) / (BAHN[1] - BAHN[0]) * 100;
function bahn(x) {
  const { d, art, ort, wach, schlaf, bringt, holt, buero } = x, k = esc(kind()), an = esc(du()), [von, bis] = BAHN, mitte = (von + bis) / 2, m = P.min, teile = [], worte = [], sagt = (t, seite = '') => worte.push(`<span class="${seite}">${t}</span>`);
  const teil = (kl, a, b, t = '') => { if (b > a) teile.push(`<b class="${kl}" style="left:${aufBahn(a)}%;width:${aufBahn(b) - aufBahn(a)}%">${t}</b>`); }, klotz = (kl, t, a = von, b = bis) => teil(kl, a, b, `<span>${t}</span>${schlaf && b === bis ? ic('mond') : ''}`);
  for (const x of anlass(d.s)) sagt(esc(x.name)); if (d.ft || d.grund && !d.ferien && !anlass(d.s).length) sagt(esc(d.ft || d.grund)); // Geburtstag, Feiertag oder Schließtag
  if (art !== 'buero' && P.schultag(d)) { if (bringt) sagt(`<b>${bringt.da}</b> bringen`); sagt('Vormittags Schule', 'rechts'); }
  if (art === 'buero') {
    if (bringt) { teil(ich, von, m(bringt.los)); teil('fahrt', m(bringt.los), m(buero ? buero[0] : bringt.da)); sagt(`<b>${bringt.da}</b> ${fremdeHand(ort) ? `zu ${esc(wer(ort))} ` : ''}bringen`); }
    if (buero) teil('buero', m(buero[0]), m(buero[1]), `<span>Büro </span>${esc(buero.join('–'))}`); else if (!bringt && !holt) teil('ruhig', von, bis, 'Frei');
    if (holt) {
      const { da, zu } = holt; teil('fahrt', m(buero ? buero[1] : holt.los), m(da)); if (zu) teil(ich + ' puffer', m(da), m(zu)); klotz(ich, k, m(zu || da)); if (zu) teile.push(`<i class="zu" style="left:${aufBahn(m(zu))}%"></i>`);
      sagt(`<b>${da}</b> ${fremdeHand(ort) ? `bei ${esc(wer(ort))} ` : ''}abholen${zu ? `, ${holt.puffer} Min. Puffer` : ''}`, 'rechts');
    }
  } else if (art === 'zusammen') klotz('z', `Mit ${an} zusammen`);
  else if (art === 'offen') klotz('offen', d.n === 'offen' ? 'Noch offen' : 'Betreuung noch offen');
  else if (art === 'urlaub') { klotz(ich, `Urlaub mit ${k}`); if (!wach) sagt(`${k} kommt morgens zu dir`); if (!schlaf) sagt(`Abends zu ${esc(wer(d.n))}`, 'rechts'); }
  else if (wach && schlaf) klotz(ich, `${k} ist bei dir`);
  else if (wach) { klotz(ich, k, von, mitte); sagt(`Übergabe an ${esc(wer(d.n))}`, 'rechts'); } else if (schlaf) { klotz(ich, k, mitte, bis); sagt(`${k} kommt zu dir`, 'rechts'); } else teil('ruhig', von, bis, 'Frei');
  if (P.oma(d.n) && !wach) sagt(`${k} ist bei ${esc(wer(d.n))}`, worte.length ? 'rechts' : '');
  return `<li data-s="${d.s}"${d.s === P.today() ? ' class="jetzt"' : ''}><span class="wtag${d.ft || P.dow(d.s) === 6 ? ' rot' : ''}">${P.WT[P.dow(d.s)]} <span>${+d.s.slice(8)}.</span></span><div class="bahn">${teile.join('')}</div>${worte.length ? `<p>${worte.join('')}</p>` : ''}${notizen(d.s).map(n => `<p class="mut nz">${ic('notiz')}<span>${esc(n.text)}</span></p>`).join('')}</li>`;
}
// Eine Woche als Balken aus 14 halben Tagen: vormittags zählt, wo das Kind aufwacht, danach, wo es schläft
function wochenreihe(mo, an) {
  const l = dieWoche(mo), k = kind(), st = [], tage = f => l.filter(f).map(x => P.WT[P.dow(x.d.s)]).join(', '), naechte = tage(x => x.schlaf), urlaub = tage(x => x.d.art === 'betreuung' && [ich, 'z'].includes(x.d.c)), s = std(l);
  l.flatMap(x => ({ urlaub: ['Urlaub', 'Urlaub'], zusammen: ['zusammen', 'zusammen'], offen: ['offen', 'offen'] }[x.art] || [x.wach ? ich : '', x.schlaf ? ich : ''])).forEach((w, i) => { const v = st.at(-1); if (v && v.w === w) v.n++; else st.push({ w, i, n: 1 }); });
  return `<button class="wr${l.some(x => x.d.ferien && x.d.art !== 'frei') ? ' fe' : ''}" data-act="mo" data-v="${mo}"${an ? ' aria-current="true"' : ''} aria-label="${esc(`Woche ab ${P.lang(mo)} ${mo.slice(0, 4)}: ${naechte ? `${k} schläft bei dir: ${naechte}` : `${k} schläft nicht bei dir`}.${urlaub ? ` Urlaub: ${urlaub}.` : ''} Büro ${s} Stunden`)}"><span>${P.vonBis(mo, mo, true)}</span><span class="halb">${st.filter(x => x.w).map(({ w, i, n }) => `<i class="${{ Urlaub: ich, zusammen: 'z' }[w] || w}" style="grid-column:${i + 1}/span ${n}">${w === 'Urlaub' && n < 4 ? 'U' : w !== ich && n > 3 ? w : ''}</i>`).join('')}</span><span>${s === '0:00' ? '–' : s}</span></button>`;
}
function gerechnet() {
  const z = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`, k = esc(kind()), { wege = {}, pause = 0 } = D.arbeit, min = n => zahl(n, 'Minute', 'Minuten'), orte = [...(cfg.kitaBis >= P.today() ? ['kita'] : []), ...(cfg.schuleAb ? ['schule'] : [])], w = P.wochenstunden(zweiWochen(meiner), ich, D.arbeit, cfg), zwei = w[0] + w[1];
  const ort = o => { const [auf, zu] = cfg.oeffnung[o], { bringt, holt } = P.dienst({ s: '2027-02-03', m: ich, n: ich, art: 'normal', c: '', ort: o }, ich, D.arbeit, cfg); return z(o === 'kita' ? 'Kita' : 'Schule', `${zu ? `Dort ist von ${esc(auf)} bis ${esc(zu)} Uhr jemand für ${k} da. ` : ''}Du bringst ${k} um ${bringt.da} Uhr und bist um ${holt.da} Uhr wieder dort.${zu ? ` Das sind ${min(holt.puffer)} Puffer. Losfahren musst du spätestens um ${holt.spaet} Uhr.` : ''}`); };
  const wegeSatz = (i, woher) => `${woher} ${orte.filter(o => wege[o]).map(o => `${o === 'kita' ? 'zur Kita' : 'zur Schule'} ${min(wege[o][i])}`).join(', ')}.`;
  return `<details id="gerechnet"><summary>So ist gerechnet</summary><ul class="fakten">${orte.map(ort).join('')}${orte.some(o => wege[o]) ? z('Wege', `${wegeSatz(0, 'Von zu Hause')}<br>${wegeSatz(1, 'Vom Büro')}`) : ''}${z('Büro', `${pause ? `Jeden Tag sind ${min(pause)} Pause abgezogen. ` : ''}Zwei normale Wochen ergeben zusammen ${P.stunden(zwei)} Stunden, im Schnitt ${P.stunden(Math.round(zwei / 2))} in der Woche.`)}${z('Plan', anzahl() || meine().length ? 'Deine Wünsche sind schon mit drin, auch wenn sie noch nicht abgemacht sind.' : einig() ? 'So wie ihr ihn abgemacht habt.' : 'So wie er im Entwurf steht.')}${D.arbeit.klaeren ? z('Zu klären', esc(D.arbeit.klaeren)) : ''}${z('Ändern', 'Andere Zeiten trägt Claude für dich ein. Diesen Bereich siehst nur du.')}</ul></details>`;
}

/* ---------- Ferienplaner ----------
   Eine Reihe nach Datum: Ferien mit ihren Wochen, dazwischen einzelne Tage (Feiertage, Schließtage, Geburtstage, Einschulung).
   U.woche = was aufgeklappt ist: eine Woche ("2027-08-02") oder ein einzelner Tag ("t2027-05-06") */
const ausFerien = (von, f = ferien.find(f => P.abschnitte(f).some(a => a.von === von))) => f && { f, a: P.abschnitte(f).find(a => a.von === von) };
let freiAn = true; try { freiAn = localStorage.getItem('betreuung.freietage') !== '0'; } catch { } // Feiertage und Schließtage zeigen? Das merkt sich jedes Gerät für sich.
function vFerien() {
  const h = P.today(), st = meiner.start(), von = st > h ? st : h, bis = P.add(h, 365), liste = ferien.filter(f => f.to >= von), nah = liste.filter(f => f.from <= bis), fern = liste.filter(f => f.from > bis).slice(0, 7);
  const kleine = (a, b) => { const l = P.anlaesse(cfg, a, b); return freiAn ? [...l, ...P.freieTage(meiner, a < von ? von : a, b).filter(x => !l.some(y => y.s === x.s))] : l; };
  return `${hinweis()}<div class="inh schmal"><div class="ankopf"><p><span class="nurhand">Tippe auf eine Woche und wähle, wer ${esc(kind())} hat.</span><span class="nurmaus">Klick auf eine Woche und wähle, wer ${esc(kind())} hat. Oder zieh einen Namen auf die Woche.</span></p>
  <button class="btn" data-act="ferien">${ic('neu')}Ferien aktualisieren</button><label class="haken"><input type="checkbox" data-act="freietage"${freiAn ? ' checked' : ''}><span>Auch Feiertage und Schließtage zeigen</span></label></div>
  <div class="magnete" aria-hidden="true">${[...DREI, 'g'].map(w => `<span class="kz magnet ${farbe(w)}" data-w="${w}">${esc(wer(w))}</span>`).join('')}</div>
  ${reihe(nah, kleine(h, bis))}
  ${fern.length ? `<details id="spaeter"><summary><h2>Spätere Ferien</h2></summary>${reihe(fern, kleine(P.add(bis, 1), fern.at(-1).to))}</details>` : ''}${zahlen(von)}</div>`;
}
// Alles untereinander. Einzelne Tage, die aufeinander folgen, teilen sich einen Kasten, jedes Jahr hat eine Überschrift.
function reihe(grosse, kleine) {
  const l = [...grosse.map(f => ({ s: f.from, f })), ...kleine].sort((x, y) => x.s < y.s ? -1 : x.s > y.s ? 1 : 0); let html = '', jahr = '', auf = false;
  const zu = () => { if (auf) html += '</section>'; auf = false; };
  for (const x of l) {
    if (x.s.slice(0, 4) !== jahr) { zu(); jahr = x.s.slice(0, 4); html += `<h2 class="jahr">${jahr}</h2>`; }
    if (x.f) { zu(); html += vBlock(x.f); } else { if (!auf) html += '<section class="fk">'; auf = true; html += einzeltag(x); }
  }
  zu(); return `<div class="raster">${html}</div>`;
}
// Lässt sich hier etwas löschen? In den Ferien alles, was nicht ganz offen ist, sonst nur, was anders ist als immer.
const wessen = a => P.lies(a.von, a.bis, meiner).wer, ferienzeit = a => a.von.slice(5) === '12-24' || P.range(a.von, a.bis).some(s => { const d = meiner.day(s); return d.grund && d.art !== 'frei'; }), leer = a => P.range(a.von, a.bis).every(s => meiner.night(s) === 'offen');
const voll = a => ferienzeit(a) ? !leer(a) : !['', 'w'].includes(wessen(a)), geloescht = a => leer(a) && P.range(a.von, a.bis).some(s => W.d[s]);
function vBlock(f) {
  const l = P.abschnitte(f), etwas = l.some(voll);
  return `<section class="fk" id="f-${f.id}"><header>${bildchen(f)}<div><h2>${esc(f.name)}</h2><p class="mut">${P.vonBis(f.from, f.to)}</p>${f.kitaBis ? `<p class="mut">Letzter Kita-Tag: ${P.lang(f.kitaBis)}</p>` : ''}</div></header>${f.from === f.to ? '' : `<div class="wt" aria-hidden="true">${P.WT.map(w => `<span>${w}</span>`).join('')}</div>`}${l.map(wochenzeile).join('')}${l.length > 1 && (etwas || l.some(geloescht)) ? `<div class="kfuss"><button class="link" data-act="${etwas ? 'loeschen' : 'zurueckholen'}" data-v="${f.id}">${etwas ? 'Alles löschen' : 'Zurückholen'}</button></div>` : ''}</section>`;
}
function einzeltag({ s, name, art, alter, hinweis }) {
  const d = tag(s), w = P.wer(d), st = d.stc || d.stn, v = 't' + s, auf = U.woche === v, gast = fremd(s, s).length, dazu = art ? alter > 0 ? `${kind()} wird ${alter}` : hinweis : d.ft ? 'Feiertag' : d.grund ? `${ortName(d)} zu` : '';
  return `<div class="wz" data-von="${v}"><button class="et" data-act="woche" data-v="${v}" aria-expanded="${auf}" aria-label="${esc(`${P.lang(s)}: ${name}${dazu ? ', ' + dazu : ''}${w ? ', ' + wer(w) : ''}${st === 'neu' ? ', dein Wunsch' : st ? ', dein Vorschlag' : ''}${gast ? `, Vorschlag von ${du()}` : ''}`)}">${malbild(art || (d.ft ? 'feiertag' : d.grund ? 'zu' : 'sommer'))}<span><b>${esc(name)}</b><span>${P.lang(s)}</span>${dazu ? `<span>${esc(dazu)}</span>` : ''}${gast ? `<span>Vorschlag von ${esc(du())}</span>` : ''}</span>${w ? `<span class="kz ${farbe(w)} ${st}">${esc({ z: 'Beide', offen: 'offen' }[w] || kurzname(w))}</span>` : ''}</button>${auf ? tagkarte({ von: s, bis: s }) : ''}</div>`;
}
function wochenzeile(a) {
  const l = P.lies(a.von, a.bis, meiner), t = P.range(a.von, a.bis).map(tag), neu = t.some(d => d.stn === 'neu' || d.stc === 'neu'), vor = !neu && t.some(d => d.stn || d.stc), auf = U.woche === a.von, gast = fremd(a.von, a.bis).length, ft = freiAn ? t.filter(d => d.ft && P.dow(d.s) < 5) : [];
  return `<div class="wz" data-von="${a.von}"><button class="wb" data-act="woche" data-v="${a.von}" aria-expanded="${auf}" aria-label="${esc(`${P.vonBis(a.von, a.bis)}: ${wochenwort(meiner, a.von, a.bis)}${neu ? ', dein Wunsch' : vor ? ', dein Vorschlag' : ''}${gast ? `, Vorschlag von ${du()}` : ''}${ft.map(d => ', ' + d.ft).join('')}`)}"><span>${P.vonBis(a.von, a.bis, true)}</span><span class="sg">${segmente(t, l)}</span></button>${ft.length ? `<p class="statt"><i class="ft"></i>${ft.map(d => `${P.vonBis(d.s, d.s)}: ${esc(d.ft)}`).join(', ')}</p>` : ''}${(neu || vor) && l.wer ? `<p class="statt">${statt()}: ${esc(wochenwort(gilt, a.von, a.bis))}</p>` : ''}${gast ? `<p class="statt">${ic('brief')}Vorschlag von ${esc(du())}</p>` : ''}${auf ? U.teil ? aufgeteilt(t) : wochenkarte(a, l, t, neu) : ''}</div>`;
}
function segmente(tage, l) { // Eine Woche als Klötze von Montag bis Sonntag
  const o = [], ganz = P.bei(l.wer) && l.nachts, wie = tage.map(d => d.stc || d.stn).find(Boolean) || '';
  for (const d of tage) {
    const w = d.art === 'normal' && 'w?'.includes(l.wer || '-') ? 'k' : d.art === 'normal' ? d.n : P.wer(d), st = w === 'k' || w === 'offen' ? '' : ganz ? wie : d.art === 'betreuung' ? d.stc || (d.c === d.n ? d.stn : '') : d.stn, x = o[o.length - 1];
    if (x && x.w === w && x.st === st) x.n++; else o.push({ w, st, n: 1, col: P.dow(d.s) + 1, ort: ortName(d) });
  }
  if (tage.length === 1) return `<span class="kz ${farbe(o[0].w)} ${o[0].st}" style="grid-column:1/-1">${esc(o[0].w === 'k' ? o[0].ort : wer(o[0].w))}</span>`;
  const text = x => { // So viele Buchstaben passen auf ein schmales Handy. Für einen einzelnen Tag reicht dort nur der erste.
    const t = x.w === 'k' ? x.ort : wer(x.w), kurz = { Zusammen: 'Beide', 'Noch offen': 'offen' }[t] || (x.w === 'k' ? t : kurzname(x.w));
    return x.n < 2 ? `<b class="lang">${esc(kurz)}</b><b class="kurz">${x.w === 'offen' ? '?' : esc(t[0])}</b>` : esc([t, kurz, t.split(' ').map(y => y[0]).join('')].find(y => y.length <= [0, 1, 7, 11, 15, 20, 24, 28][x.n]) || t[0]);
  };
  return o.map(x => `<span class="kz ${farbe(x.w)} ${x.st}" style="grid-column:${x.col}/span ${x.n}">${text(x)}</span>`).join('');
}
function wochenkarte(a, l, tage, neu) {
  const k = esc(kind()), xmas = a.von.slice(5) === '12-24', pflege = tage.some(d => d.grund && d.art !== 'frei'), kita = tage.some(d => d.ort === 'kita' && d.art !== 'frei'), we = tage.some(d => P.dow(d.s) > 4), p = esc(nm(l.wer));
  const vier = xmas ? [] : pflege ? [['g', 'Ganztag']] : [['w', wieImmer(a.von, a.bis)]], weitere = pflege && !xmas ? ['oa', 'ob'] : [], oma = P.oma(l.wer), abends = oma && !l.nachts ? tage.filter(d => d.n !== l.wer) : [], teils = abends.length && abends.length < tage.length, amWe = wochenende(meiner, a.von, a.bis), nurTag = P.bei(l.wer) && !l.nachts && !teils, weg = geloescht(a);
  const satz = l.wer === 'z' ? `${k} ist am Tag mit ${esc(beide())} zusammen. ${nurTag ? 'Abends ist es wie in jeder Woche.' : `Wo ${k} schläft, entscheiden beide spontan.`}`
    : l.wer === 'a' || l.wer === 'b' ? nurTag ? `${p} ist am Tag bei ${k}. Abends ist es wie in jeder Woche.` : !pflege && !kita ? `${k} geht in die Schule und ist sonst die ganze Zeit bei ${p}.` : `${k} ist die ganze Zeit bei ${p}, auch nachts${we ? ' und am Wochenende' : ''}.`
    : { g: `${k} ist am Tag im Ganztag der Schule. Abends und am Wochenende ist es wie in jeder Woche.`, w: kita ? 'Die Kita hat offen. Alles ist wie in jeder Woche.' : 'Alles ist wie in jeder Woche.', '': tage.every(d => d.n === 'offen') ? `Diese Woche ist noch offen. Plant sie zusammen, am besten mit wenigen Wechseln für ${k}.` : `Hier fehlt noch jemand: Wer passt am Tag auf ${k} auf?`, '?': 'Die Tage sind verschieden. Was du hier wählst, gilt für die ganze Woche.' }[l.wer] || (nurTag ? `${esc(wer(l.wer))} passt am Tag auf. Abends ist es wie in jeder Woche.` : teils && we ? `${k} ist von Montag bis Freitag bei ${esc(wer(l.wer))}, auch nachts. Am Wochenende ist ${k} bei ${esc(wer(amWe))}.` : `${k} ist ${teils ? '' : 'die ganze Zeit '}bei ${esc(wer(l.wer))}, auch nachts${we ? ' und am Wochenende' : ''}.${abends.map(d => ` Nur in der Nacht zum ${P.vonBis(P.add(d.s, 1), P.add(d.s, 1))} schläft ${k} bei ${esc(wer(d.n))}.`).join('')}`);
  return `<div id="karte">${kartenkopf(`Wer hat ${kind()} ${xmas ? 'an Weihnachten' : `${a.von === a.bis ? 'am' : 'vom'} ${P.vonBis(a.von, a.bis)}`}?`)}<div class="wahl vier">${[...DREI.map(w => [w, wer(w)]), ...vier].map(([w, t]) => klotz('nimm', w, t, l.wer === w, w === 'w' ? 'weit' : farbe(w))).join('')}</div>
  <p style="margin-top:10px">${satz}${neu && !weg ? ' <button class="link" data-act="zuruecknehmen">Zurücknehmen</button>' : ''}</p>${urlaubssatz(tage)}${vorschlagHier(a.von, a.bis)}
  ${oma && we && !nurTag ? `<div id="wochenende"><p class="frage">Und wer hat ${k} am Wochenende?</p><div class="wahl drei">${[...PERS, l.wer].map(w => klotz('wochenende', w, wer(w), amWe === w)).join('')}</div></div>` : ''}
  ${weitere.length || P.bei(l.wer) && !xmas && (pflege || kita) ? `<details id="mehr"${oma ? ' open' : ''}><summary>Andere Möglichkeiten</summary>${weitere.length ? `<div class="wahl">${weitere.map(w => klotz('nimm', w, wer(w), l.wer === w)).join('')}</div>` : ''}${P.bei(l.wer) && l.wer !== 'z' && (pflege || kita) ? `<label class="haken"><input type="checkbox" data-act="nurtag"${nurTag ? ' checked' : ''}><span>Nur am Tag, abends wie in jeder Woche</span></label>` : ''}</details>` : ''}
  <div class="reihe" style="margin-top:14px">${tage.length > 1 ? '<button class="btn" data-act="aufteilen">Tage aufteilen</button>' : ''}${weg ? '<button class="btn" data-act="zurueckholen">Zurückholen</button>' : ferienzeit(a) && !leer(a) ? `<button class="btn" data-act="loeschen">${ic('weg')}Löschen</button>` : ''}</div>
</div>`;
}
/* Eine Woche aufteilen: Erst Tage antippen, dann wählen, wer das Kind hat. U.teil = {tage, fertig}: Nach der Wahl bleibt die Auswahl stehen,
   damit zu sehen ist, was gilt. Der nächste Tipp auf einen Tag beginnt eine neue. */
const hatTag = d => d.art === 'normal' ? d.ort === 'kita' ? 'w' : d.n : P.wer(d), tagname = (d, w = hatTag(d)) => w === 'w' ? 'Kita' : wer(w);
function aufgeteilt(alle) {
  const k = esc(kind()), an = alle.filter(d => U.teil.tage.includes(d.s)), w = new Set(an.map(hatTag)), eins = w.size === 1 ? [...w][0] : '?', amTag = an.filter(d => d.art !== 'frei' && !(d.art === 'normal' && d.ort === 'schule')), pflege = amTag.some(d => d.grund), kita = amTag.some(d => !d.grund), xmas = alle[0].s.slice(5) === '12-24';
  const nurTag = amTag.some(d => d.c !== d.n), zeiten = an.reduce((l, d) => { const x = l.at(-1); if (x && P.add(x[1], 1) === d.s) x[1] = d.s; else l.push([d.s, d.s]); return l; }, []).map(([a, b]) => `${a === b ? 'am' : 'vom'} ${P.vonBis(a, b)}`), abends = [...new Set(an.map(d => d.n))].map(n => n === 'offen' ? '' : esc(wer(n))), nacht = abends.every(Boolean) ? ` Abends ist ${k} bei ${abends.join(', dann bei ')}.` : '';
  const satz = eins === '?' ? 'Diese Tage sind verschieden.' : eins === 'z' ? `${k} ist dann mit ${esc(beide())} zusammen.` : P.bei(eins) ? amTag.length && nurTag ? `${esc(wer(eins))} ist am Tag bei ${k}.${nacht}` : `${k} ist dann bei ${esc(wer(eins))}, auch nachts.` : eins === 'g' ? `${k} ist am Tag im Ganztag der Schule.${nacht}` : eins === 'w' ? `Die Kita hat offen.${nacht}` : 'Hier ist noch nichts vergeben.';
  return `<div id="karte">${kartenkopf('Woche aufteilen')}<p>Tippe auf die Tage, die du ändern möchtest. Dann wähle, wer ${k} hat.</p>
  <div class="tagwahl">${alle.map(d => { const x = U.teil.tage.includes(d.s), v = hatTag(d); return `<button class="kz ${farbe(v)} ${v === 'w' || v === 'offen' ? '' : d.stc || d.stn}" data-act="tagwahl" data-v="${d.s}" aria-pressed="${x}" aria-label="${esc(`${P.lang(d.s)}: ${tagname(d)}`)}"><span>${P.WT[P.dow(d.s)]}</span><span>${+d.s.slice(8)}.</span></button>`; }).join('')}</div>
  ${an.length ? `<p class="frage">Wer hat ${k} ${zeiten.join(' und ')}?</p><div class="wahl vier">${[...DREI, ...(pflege && !xmas ? ['g'] : kita ? ['w'] : [])].map(v => klotz('nimm', v, v === 'w' ? 'Kita wie immer' : wer(v), eins === v, v === 'w' ? 'weit' : farbe(v))).join('')}</div><p style="margin-top:10px">${satz}</p>${urlaubssatz(alle)}
  ${pflege && !xmas || P.bei(eins) && eins !== 'z' && amTag.length ? `<details id="mehr"${P.oma(eins) ? ' open' : ''}><summary>Andere Möglichkeiten</summary>${pflege && !xmas ? `<div class="wahl">${['oa', 'ob', ''].map(v => klotz('nimm', v, wer(v), (eins === 'offen' ? '' : eins) === v)).join('')}</div>` : ''}${P.bei(eins) && eins !== 'z' && amTag.length ? `<label class="haken"><input type="checkbox" data-act="nurtag"${nurTag ? ' checked' : ''}><span>Nur am Tag, abends wie in jeder Woche</span></label>` : ''}</details>` : ''}` : ''}
  <div class="reihe" style="margin-top:14px"><button class="btn" data-act="aufteilen">Wieder die ganze Woche</button></div></div>`;
}
function urlaubssatz(tage) {
  const s = [], jahre = [...new Set(tage.map(d => d.s.slice(0, 4)))];
  for (const p of PERS) {
    const n = tage.filter(d => d.art === 'betreuung' && (d.c === p || d.c === 'z') && cfg.arbeitstage[p].includes(P.dow(d.s))).length; if (n) s.push(`${nm(p)} nimmt dafür ${zahl(n, 'Tag', 'Tage')} Urlaub.`);
    for (const y of n ? jahre : []) { const zuviel = meiner.urlaub(p, y) - cfg.urlaub[p]; if (zuviel > 0) s.push(`Für ${y} reichen die ${cfg.urlaub[p]} Urlaubstage dann nicht: Es fehlen ${zuviel}.`); }
  }
  return s.length ? `<p class="mut" style="margin-top:6px">${esc(s.join(' '))}</p>` : '';
}
// Zahlen helfen beim Planen, sollen aber nichts vergleichen. Darum stehen sie zugeklappt am Ende.
function zahlen(von) {
  const jahre = [0, 1, 2, 3].map(i => +von.slice(0, 4) + i).filter(y => PERS.some(p => meiner.urlaub(p, y))), nt = meiner.naechte(von, P.add(von, 363));
  return `<details id="zahlen"><summary>Wie viel Urlaub ist noch frei?</summary><p>Das bleibt übrig, wenn ihr die Ferien so plant:</p><ul class="fakten">${jahre.map(y => `<li><b>${y}</b><span>${PERS.map(p => `${esc(nm(p))} noch ${cfg.urlaub[p] - meiner.urlaub(p, y)} von ${cfg.urlaub[p]} Tagen`).join('<br>')}</span></li>`).join('')}</ul><p class="mut">Einzelne freie Tage der Schule kommen dazu, sobald sie feststehen.</p>${nt.a + nt.b ? `<p class="mut">Nächte in den ersten 12 Monaten: ${PERS.map(p => `${nt[p]} bei ${esc(nm(p))}`).join(', ')}.</p>` : ''}</details>`;
}

/* ---------- Vorschläge ---------- */
const marke = w => `<span class="kz tn ${farbe(w)}">${esc(wer(w))}</span>`;
// Eine Änderung: Wann, bisher, neu
const zeile = (g, weg) => `<li class="az${weg ? ' mitweg' : ''}"><p>${esc(P.mitJahr(g.von, g.bis))}</p>${g.alt.map(marke).join('')}${ic('pfeil')}${g.neu.map(marke).join('')}${g.ohneKita || g.nurTag ? `<small>${g.nurTag ? 'Nur am Tag' : 'Urlaub, ohne Kita'}</small>` : ''}${weg ? `<button class="weg" data-act="raus" data-v="${g.von}" data-bis="${g.bis}" aria-label="${P.mitJahr(g.von, g.bis)} entfernen">${ic('zu')}</button>` : ''}</li>`;
const zeilen = (r, gr, weg) => (r ? `<div style="margin-top:10px"><p class="reihe" style="justify-content:space-between"><b>${P.modell(r.pat) ? `Modell ${P.MUSTER[P.modell(r.pat)].kurz} ab` : 'Ab'} ${P.datum(r.from)}, alle zwei Wochen von vorn:</b>${weg ? `<button class="weg" style="position:static;margin:0" data-act="raus" data-v="r" aria-label="Wochenrhythmus entfernen">${ic('zu')}</button>` : ''}</p>${muster(r.pat)}</div>` : '') + (gr.length ? `<ul class="azs">${gr.map(g => zeile(g, weg)).join('')}</ul>` : '');
const muster = (pat, act) => `<div class="muster">${P.WT.map(w => `<span>${w}</span>`).join('')}${[...pat].map((p, i) => act ? `<button class="kz ${farbe(p)}" data-act="${act}" data-v="${i}" aria-label="${P.WTL[i % 7]}, Woche ${i < 7 ? 1 : 2}: ${esc(nm(p))}">${esc(nm(p).slice(0, 4))}</button>` : `<div class="kz ${farbe(p)}">${esc(nm(p).slice(0, 4))}</div>`).join('')}</div>`;
function vVorschlaege() {
  const neueste = (x, y) => y.at - x.at, dran = antwort().sort(neueste), weg = meine().sort(neueste), alt = D.vor.filter(p => p.status !== 'offen').sort((x, y) => y.decidedAt - x.decidedAt), an = esc(du());
  const leer = `<div class="leerbild"><svg viewBox="0 0 150 90" aria-hidden="true"><path d="M20 26a8 8 0 0 1 8-8h94a8 8 0 0 1 8 8v48a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8z" fill="#fff3cf"/><path d="M20 74a8 8 0 0 0 8 8h94a8 8 0 0 0 8-8L87 48 75 57l-12-9z" fill="#ffcf4d"/><path d="M22 21l53 38 53-38" fill="none" stroke="#e9a81c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M75 37c-9-7-15-11-15-18a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 7-6 11-15 18z" fill="#d6336c"/></svg><h2>Gerade ist nichts offen</h2><p>${einig() ? 'Möchtest du etwas anders haben?' : 'Der Plan ist noch ein Entwurf. Möchtest du etwas anders haben?'} Tippe im Kalender auf einen Tag oder unter Ferien auf eine Woche.</p><div class="reihe"><button class="btn" data-act="tab" data-v="kalender">Zum Kalender</button><button class="btn" data-act="tab" data-v="ferien">Zu den Ferien</button>${einig() || anzahl() ? '' : '<button class="btn voll" data-act="schicken">Entwurf passt für mich</button>'}</div></div>`;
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
  const werktage = l => l.length > 2 && l.every((x, i) => !i || x === l[i - 1] + 1) ? `${P.WT[l[0]]} bis ${P.WT[l[l.length - 1]]}` : l.map(i => P.WT[i]).join(', '), st = gilt.start(), rh = st ? zweiWochen(gilt, st) : '';
  const alles = Object.assign({}, ...ja.map(p => p.d || {})), gr = st ? P.gruppen(alles, mach(ja.filter(p => p.r).map(({ r }) => ({ r }))), gilt) : [];
  return `<div class="inh schmal"><section><h2>So geht es</h2><ol class="schritte">
  <li><span class="probe">${bauklotz('morgens', 'a', nm('a'))}${bauklotz('nachts', 'b', nm('b'))}</span><span>Der Mond zeigt, bei wem ${k} schläft. Stehen zwei Namen da, ist Wechsel: Oben, wer morgens bringt, unten, wer abholt.</span></li>
  <li><span class="kz ${ich} neu">${esc(nm(ich))}</span><span>Möchtest du etwas anders haben? Tippe im Kalender auf einen Tag oder unter Ferien auf eine Woche und wähle, wer ${k} hat. Gestrichelt heißt: Noch nicht abgemacht.</span></li>
  <li><span class="btn voll">An ${an}</span><span>Die App merkt sich alles als deinen Wunschplan. Nur du siehst ihn, bis du ihn an ${an} schickst.</span></li>
  <li><span class="btn voll">Ja, passt</span><span>Abgemacht ist es erst, wenn die andere Person Ja sagt. ${heim ? 'Wer Mitteilungen eingeschaltet hat, erfährt sofort davon.' : 'Die App meldet sich nicht von selbst: Schreib kurz eine Nachricht, wenn du etwas geschickt hast.'}</span></li></ol></section>
  ${heim ? vGeraete() : ''}
  <section><h2>Jede normale Woche</h2><p style="margin-top:6px">Das wiederholt sich alle zwei Wochen${P.modell(rh) ? `. Das Modell heißt ${P.MUSTER[P.modell(rh)].kurz}` : ''}:</p>${rh ? muster(rh) : ''}<button class="btn" data-act="modelle">Andere Modelle ansehen</button>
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
  <section id="geraete"><h2>Geräte</h2><p style="margin-top:6px">Hier ist der Kalender angemeldet. Ist ein Handy weg, melde es ab. Dann ist dort nichts mehr zu sehen.</p>
  <ul class="fakten geraete">${l.map(g => `<li><div><b>${esc(nm(g.person))}</b><span class="mut">${esc(g.name)}${g.dieses ? ', dieses Gerät' : g.zuletzt ? `, zuletzt am ${zeit(g.zuletzt)}` : ''}</span></div>${ich === 'a' || g.person === ich ? kn('geraetweg', 'Abmelden', g.id) : ''}</li>`).join('')}</ul>
  <div class="reihe" style="margin-top:12px">${ich === 'a' ? kn('einladen', `${an} einladen`, 'b') : ''}${kn('einladen', 'Weiteres Gerät verbinden', ich)}</div></section>`;
}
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
function zeichneSheet(auf) {
  const el = $('#sheet'), s = U.sheet; if (!s || (!auf && tippt())) return;
  const alt = el.querySelector('.sb'), top = auf || !alt ? 0 : alt.scrollTop, [titel, koerper, fussleiste] = { notiz: sNotiz, modelle: sModelle, rhythmus: sRhythmus, schicken: sSchicken, komm: sKomm, nein: sNein, ferien: sFerien, einladen: sEinladen }[s.typ](s);
  el.innerHTML = `<div class="st"><h2 id="sheet-titel">${esc(titel)}</h2><button class="btn" data-act="zu">Schließen</button></div><div class="sb">${koerper}</div><div class="sf">${fussleiste}</div>`;
  el.querySelectorAll('[data-feld]').forEach(f => { const v = s.f && s.f[f.dataset.feld]; if (v != null) f.value = v; });
  if (!el.open) el.showModal();
  el.querySelector('.sb').scrollTop = top; zeigeFrage();
}
const sNotiz = s => [`Notiz zum ${P.vonBis(s.s, s.s)}`, `<p>Ihr seht sie beide.</p><label for="f-text">Was ist wichtig?</label><textarea id="f-text" data-feld="text" maxlength="600" placeholder="Zum Beispiel: Oma holt um 14 Uhr ab, Turnbeutel mitnehmen"></textarea>`, '<button class="btn voll" data-act="notizneu">Notiz speichern</button>'];
function sRhythmus(s) {
  return ['Selbst zusammenstellen', `<p>Diese zwei Wochen wiederholen sich. Tippe auf einen Tag, um ihn zu ändern.</p>${muster(s.pat, 'patt')}
  <div class="reihe"><button class="btn" data-act="drehen">Personen tauschen</button><button class="btn" data-act="schieben">Wochen tauschen</button></div>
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
const vDoc = v => db.doc('vorschlaege/' + v), wDoc = () => db.doc(`data/users/${uid}/wunsch`);

// Der Wunschplan speichert sich nach jeder Änderung selbst. Kommt währenddessen die nächste, folgt sie gleich danach.
function setze(f) { const w = klon(W); f(w); U.w = w; rechne(); U.w = klon(W); zeichne(); merke(); sichere(); }
let sichert = null;
function sichere() {
  return sichert ||= (async () => {
    try { while (U.w && db && uid) { const w = U.w, x = Object.keys(w.d).length || w.r || w.re ? { ...klon(w), at: Date.now() } : null; if (x) await wDoc().set(x); else if (D.wunsch) await wDoc().delete(); D.wunsch = x; hakt = false; if (U.w === w) U.w = null; } }
    catch (e) { console.warn(e); hakt = true; setTimeout(sichere, 4000); }
    finally { sichert = null; leiste(); merke(); }
  })();
}
async function leere() { U.w = { r: null, d: {}, re: null }; rechne(); await (sichert || 0); await sichere(); zeichne(); }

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
const zeitraum = () => { if (U.tab !== 'ferien') return [U.tage.von, U.tage.bis]; if (U.woche[0] === 't') return [U.woche.slice(1), U.woche.slice(1)]; const { a } = ausFerien(U.woche); return [a.von, a.bis]; };
const halte = (el, f) => fest(`#karte [data-act="${el.dataset.act}"][data-v="${el.dataset.v ?? ''}"]`, f, true);
const stelle = () => U.tab === 'ferien' ? `[data-act="woche"][data-v="${U.woche}"]` : `.tag[data-v="${U.tage.bis}"]`;
// Eine Ferienwoche vergeben. Einzelne Ferientage gelten nur am Tag, wenn sie nicht schon ganz bei jemandem waren.
function vergib(von, bis, w, nurTag) {
  const l = P.lies(von, bis, meiner), kurz = P.diff(bis, von) < 2 && von.slice(5) !== '12-24' && !(l.nachts && P.range(von, bis).some(s => meiner.night(s) !== meiner.rhythmus(s)));
  const d = P.oma(w) && !(nurTag ?? kurz) ? P.omawoche(von, bis, w, meiner) : P.stelle(von, bis, w, meiner, nurTag ?? kurz); if (!w) for (const s in d) if (fuss.night(s) === 'offen') d[s].n = 'offen'; // wieder ganz offen, so wie vorher
  setze(x => rein(x, d));
}
// Aufgeteilt: Nur die gewählten Tage. Noch offen heißt, dass gar nichts vergeben ist, auch nachts nicht.
function vergibTage(w, nurTag) {
  const d = w ? P.teile(U.teil.tage, w, meiner, nurTag) : Object.fromEntries(U.teil.tage.map(s => [s, { n: 'offen', c: '' }])); U.teil = { ...U.teil, fertig: true }; setze(x => rein(x, d));
}
/* Was für eine Woche geplant ist, löschen: Ferien sind dann ganz offen, auch nachts und am Wochenende. Wochen mit Kita oder Schule laufen wie immer.
   U.weg merkt sich, was in meinem Wunschplan stand, damit sich alles zurückholen lässt. */
const raeume = l => setze(w => { for (const { von, bis } of l) {
  const frei = ferienzeit({ von, bis }), wieder = P.stelle(von, bis, 'w', meiner);
  for (const s of P.range(von, bis)) { U.weg = { ...U.weg, [s]: w.d[s] || null }; rein(w, { [s]: frei ? { n: 'offen', c: '' } : wieder[s] }); }
} });
const holZurueck = l => setze(w => { for (const { von, bis } of l) for (const s of P.range(von, bis)) { if (U.weg?.[s]) w.d[s] = U.weg[s]; else delete w.d[s]; } });
const ohneModell = () => { if (U.modell) { U.modell = ''; U.tage = null; rechne(); } }; // Die Vorschau gibt es nur im Kalender
const AKT = {
  tab: v => { ohneModell(); U.tab = v; zeichne(); $('#main').scrollTop = 0; if (v === 'vorschlaege') gesehen(); },
  monat: v => { const [y, m] = U.monat.split('-').map(Number); U.monat = P.iso(Date.UTC(y, m - 1 + +v, 1)).slice(0, 7); U.gewaehlt = true; if (U.tage && !U.tage.mehr) U.tage = null; zeichne(); },
  heute: () => { const h = P.today(); fest(`.tag[data-v="${h}"]`, () => { U.monat = h.slice(0, 7); U.gewaehlt = true; U.tage = { von: h, bis: h }; zeichne(); }); },
  tag: v => fest(`.tag[data-v="${v}"]`, () => {
    const t = U.tage; if (t && t.mehr) { const [von, bis] = [t.von, v].sort(); U.tage = { von, bis }; } else U.tage = t && t.von === v && t.bis === v ? null : { von: v, bis: v };
    zeichne();
  }),
  mo: (v, el) => { U.mo = v === '1' || v === '-1' ? P.add(dichAb(), 7 * v) : v || ''; zeichne(); if (el.closest('.wr') || !v) $('#main').scrollTop = 0; },
  mehrere: () => fest(stelle(), () => { U.tage.mehr = true; zeichne(); }),
  zuklappen: () => fest(stelle(), () => { if (U.tab === 'ferien') U.woche = ''; else U.tage = null; zeichne(); }),
  gib: (p, el) => halte(el, () => { const [von, bis] = zeitraum(), d = {}; for (const s of P.range(von, bis)) { const x = meiner.day(s); d[s] = { n: p, ...(x.c && x.c === x.n || x.n === 'offen' ? { c: p } : {}) }; } setze(w => rein(w, d)); }), // Im Urlaub und an offenen Tagen ist auch am Tag da, wer die Nacht übernimmt
  ohnekita: (v, el) => { const [von, bis] = zeitraum(), d = {}; for (const s of P.range(von, bis)) { const x = meiner.day(s); if (x.ort === 'kita' && x.art !== 'frei' && !x.grund) d[s] = { c: el.checked ? x.n : '' }; } setze(w => rein(w, d)); },
  amtag: (c, el) => halte(el, () => { const [von, bis] = zeitraum(), d = {}; for (const s of P.range(von, bis)) { const x = meiner.day(s); if (x.grund && x.art !== 'frei') d[s] = { c, ...(P.oma(x.n) && x.n !== c ? { n: meiner.rhythmus(s) } : {}) }; } setze(w => rein(w, d)); }),
  zuruecknehmen: () => fest(stelle(), () => { const [von, bis] = zeitraum(); setze(w => { for (const s of P.range(von, bis)) delete w.d[s]; }); }),
  woche: v => fest(`[data-act="woche"][data-v="${v}"]`, () => { U.woche = U.woche === v ? '' : v; const x = U.woche && ausFerien(v); U.teil = x && wessen(x.a) === '?' ? { tage: [] } : null; zeichne(); }),
  nimm: (w, el) => halte(el, () => U.teil ? vergibTage(w) : vergib(...zeitraum(), w)),
  nurtag: (v, el) => { if (U.teil) return vergibTage(hatTag(meiner.day(U.teil.tage[0])), el.checked); const [von, bis] = zeitraum(); vergib(von, bis, P.lies(von, bis, meiner).wer, el.checked); },
  wochenende: (w, el) => halte(el, () => { const [von, bis] = zeitraum(); setze(x => rein(x, Object.fromEntries(P.range(von, bis).filter(s => P.dow(s) > 3).map(s => [s, { n: w }])))); }), // von Freitagabend bis Montagmorgen
  aufteilen: () => fest(stelle(), () => { U.teil = U.teil ? null : { tage: [] }; zeichne(); }),
  tagwahl: (s, el) => halte(el, () => { const t = U.teil.fertig ? [] : U.teil.tage; U.teil = { tage: t.includes(s) ? t.filter(x => x !== s) : [...t, s] }; zeichne(); }),
  loeschen: v => { // v = ganze Ferien, sonst das Aufgeklappte
    const f = v && ferien.find(x => x.id === v); if (f) return raeume(P.abschnitte(f).filter(voll));
    fest(stelle(), () => { if (U.woche[0] === 't') setze(w => rein(w, { [U.woche.slice(1)]: { c: '' } })); else raeume([ausFerien(U.woche).a]); });
  },
  zurueckholen: v => { const f = v && ferien.find(x => x.id === v); if (f) holZurueck(P.abschnitte(f).filter(geloescht)); else fest(stelle(), () => holZurueck([ausFerien(U.woche).a])); },
  freietage: (v, el) => { freiAn = el.checked; try { localStorage.setItem('betreuung.freietage', freiAn ? '1' : '0'); } catch { } zeichne(); },
  zuferien: v => { ohneModell(); U.tab = 'ferien'; zeichne(); const el = document.getElementById('f-' + v), zu = el && el.closest('details'); if (zu) zu.open = true; $('#main').scrollTop = 0; if (el) $('#main').scrollTop = el.getBoundingClientRect().top - $('#main').getBoundingClientRect().top - 12; },
  raus: (v, el) => { setze(w => { if (v === 'r') w.r = null; else for (const s of P.range(v, el.dataset.bis)) delete w.d[s]; }); if (anzahl()) zeichneSheet(true); else schliesse(); },
  leeren: (v, el) => sicher(el, async () => { if (await tu(leere, 'Alles verworfen.')) schliesse(); }),
  schicken: () => { const alt = D.vor.find(p => p.id === W.re && p.by === ich) || dazu()[0]; fenster({ typ: 'schicken', f: { msg: alt ? alt.msg : '' } }); },
  abschicken: async () => { if (await tu(() => sende((U.sheet.f.msg || '').trim()), `An ${du()} geschickt. ${heim?.anderePush() ? 'Die Mitteilung ist unterwegs.' : 'Sag kurz Bescheid.'}`)) schliesse(); }, // Danach geht es dort weiter, wo man gerade war
  modelle: () => fenster({ typ: 'modelle' }),
  modell: pat => { U.modell = pat; U.tab = 'kalender'; U.tage = null; const ab = rhythmusAb().slice(0, 7); if (U.monat < ab) { U.monat = ab; U.gewaehlt = true; } rechne(); schliesse(); $('#main').scrollTop = 0; },
  modelltausch: () => { U.modell = P.tausche(U.modell); rechne(); zeichne(); },
  modellweg: () => { ohneModell(); zeichne(); },
  modellja: () => { const pat = U.modell, from = rhythmusAb(); ohneModell(); setze(w => { w.r = { from, pat }; }); sag(`Übernommen in deinen Wunschplan, ab ${P.datum(from)}.`); },
  rhythmus: () => { const from = rhythmusAb(), pat = zweiWochen(meiner, from); ohneModell(); fenster({ typ: 'rhythmus', pat, f: { from } }); zeichne(); },
  patt: v => { const p = [...U.sheet.pat]; p[v] = andere(p[v]); U.sheet.pat = p.join(''); zeichneSheet(); },
  drehen: () => { U.sheet.pat = P.tausche(U.sheet.pat); zeichneSheet(); }, schieben: () => { U.sheet.pat = U.sheet.pat.slice(7) + U.sheet.pat.slice(0, 7); zeichneSheet(); },
  rhythmusneu: () => { const { pat, f: { from } } = U.sheet; if (!from) return sag('Bitte wähle, ab wann es gilt.'); setze(w => { w.r = { from, pat }; }); U.tab = 'kalender'; U.tage = null; U.monat = from.slice(0, 7); U.gewaehlt = true; schliesse(); $('#main').scrollTop = 0; },
  zu: () => schliesse(),
  gegen: (v, el) => { // Vorschlag in den eigenen Wunschplan holen, um etwas daran zu ändern
    const p = D.vor.find(x => x.id === v), lade = () => {
      if (W.re !== v) setze(w => { w.r = p.r || null; w.d = klon(p.d || {}); w.re = v; });
      const s = [p.r && p.r.from, ...Object.keys(p.d || {})].filter(Boolean).sort()[0], f = s && !p.r && ferien.find(f => P.abschnitte(f).some(a => a.von <= s && s <= a.bis));
      U.tage = null; U.woche = ''; if (f) { schliesse(); AKT.zuferien(f.id); } else { U.tab = 'kalender'; if (s) { U.monat = s.slice(0, 7); U.gewaehlt = true; } schliesse(); $('#main').scrollTop = 0; }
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
    U.tab = 'ferien'; U.woche = ''; schliesse(); $('#main').scrollTop = 0; sag(gr.length ? 'Übernommen. Schau dir den Vorschlag in Ruhe an.' : 'Die Ferientermine sind aktuell.');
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
let gz; function gesehen() { if (!uid || !D.kom.some(k => k.by !== ich && k.at > D.gesehen)) return; clearTimeout(gz); gz = setTimeout(() => db.doc(`data/users/${uid}/stand`).set({ gesehen: Date.now() }).catch(() => {}), 2500); }

let schluck = false; // nach dem Ziehen folgt noch ein Klick, der nicht zählt
document.addEventListener('click', e => { if (schluck) { schluck = false; return; } const b = e.target.closest('[data-act]'); if (!b || b.disabled || b.type === 'checkbox') return; AKT[b.dataset.act](b.dataset.v, b); merke(); });
document.addEventListener('change', e => { const b = e.target; if (b.type === 'checkbox' && b.dataset.act) { AKT[b.dataset.act](b.dataset.v, b); merke(); } });
document.addEventListener('input', e => { const k = e.target.dataset.feld; if (k && U.sheet) { (U.sheet.f = U.sheet.f || {})[k] = e.target.value; merke(); } });
document.addEventListener('focusout', e => { if (e.target.closest('#sheet') && !(e.relatedTarget && e.relatedTarget.closest('[data-act]'))) setTimeout(() => { if (wartet) neueDaten(); }, 60); });
$('#sheet').addEventListener('cancel', e => { e.preventDefault(); schliesse(); });
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') schliesse(); });

/* ---------- Ziehen mit der Maus ----------
   Im Ferienplaner: Einen Namen auf eine Woche ziehen. Im Kalender: Über mehrere Tage ziehen. */
let zug = null;
const unterZeiger = (e, sel) => document.elementFromPoint(e.clientX, e.clientY)?.closest(sel);
document.addEventListener('pointerdown', e => {
  schluck = false; if (e.button) return; const m = e.target.closest('.magnet'), t = e.pointerType === 'mouse' && e.target.closest('.tag');
  if (m) { e.preventDefault(); const r = m.getBoundingClientRect(), g = m.cloneNode(true); g.classList.add('flug'); g.style.width = r.width + 'px'; document.body.append(g); zug = { w: m.dataset.w, g, dx: e.clientX - r.left, dy: e.clientY - r.top }; bewege(e); }
  else if (t) zug = { von: t.dataset.v, bis: t.dataset.v };
});
function bewege(e) {
  if (zug.g) {
    zug.g.style.transform = `translate(${e.clientX - zug.dx}px,${e.clientY - zug.dy}px) rotate(-3deg)`;
    const z = unterZeiger(e, '.wz'); if (z !== zug.ziel) { zug.ziel?.classList.remove('ziel'); z?.classList.add('ziel'); zug.ziel = z; }
    const r = $('#main').getBoundingClientRect(), oben = e.clientY < r.top + 90; if (!oben) zug.weg = true; zug.y = oben ? zug.weg ? -9 : 0 : e.clientY > r.bottom - 60 ? 9 : 0; if (zug.y && !zug.rollt) rolle(); // Am Rand rollt die Liste mit. Die Namen liegen selbst am oberen Rand: Dort zählt es erst, wenn der Zeiger einmal weg war.
  } else {
    const t = unterZeiger(e, '.tag'); if (!t || t.dataset.v === zug.bis) return; zug.bis = t.dataset.v;
    const [a, b] = [zug.von, zug.bis].sort(); document.querySelectorAll('.tag').forEach(x => x.classList.toggle('an', a <= x.dataset.v && x.dataset.v <= b));
  }
}
function rolle() { if (!zug || !zug.y) { if (zug) zug.rollt = false; return; } zug.rollt = true; $('#main').scrollTop += zug.y; requestAnimationFrame(rolle); }
document.addEventListener('pointermove', e => { if (zug) bewege(e); });
function losgelassen(e) {
  if (!zug) return; const z = zug; zug = null;
  if (z.g) {
    z.g.remove(); if (!z.ziel) { if (e.type === 'pointerup') sag('Zieh den Namen auf eine Woche.'); return; }
    z.ziel.classList.remove('ziel'); if (e.type !== 'pointerup') return;
    const v = z.ziel.dataset.von; if (v[0] === 't') { const s = v.slice(1); if (z.w === 'g' && meiner.day(s).ort !== 'schule') return sag('Ganztag gibt es nur in der Schulzeit.'); setze(w => rein(w, P.teile([s], z.w, meiner))); sag(`${P.vonBis(s, s)}: ${wer(P.wer(meiner.day(s)))}`); return merke(); }
    const { a } = ausFerien(v), wo = P.range(a.von, a.bis).map(meiner.day), w = z.w === 'g' && !wo.some(d => d.grund && d.art !== 'frei') ? 'w' : z.w;
    if (z.w === 'g' && a.von.slice(5) === '12-24') return sag('An Weihnachten ist kein Ganztag.');
    fest(`.wb[data-v="${a.von}"]`, () => vergib(a.von, a.bis, w)); sag(`${P.vonBis(a.von, a.bis)}: ${wochenwort(meiner, a.von, a.bis)}`); merke();
  } else if (z.von !== z.bis && e.type === 'pointerup') { schluck = true; const [von, bis] = [z.von, z.bis].sort(); fest(`.tag[data-v="${bis}"]`, () => { U.tage = { von, bis }; gemalt.delete($('#main')); zeichne(); }); merke(); setTimeout(() => { schluck = false; }, 50); }
}
document.addEventListener('pointerup', losgelassen); document.addEventListener('pointercancel', losgelassen);

let wartet = false;
function neueDaten() { // Ein Feld, in das gerade getippt wird, bleibt stehen; das Fenster zeigt neue Daten erst nach dem Verlassen des Feldes.
  rechne(); if (bereit && U.tage === undefined) { const h = P.today(), st = gilt.start(); U.tage = st && st <= h ? { von: h, bis: h } : null; } // Läuft der Plan, ist heute aufgeklappt
  zeichne(); wartet = tippt(); if (U.sheet && !wartet) zeichneSheet();
}
const merke = () => window.claude?.hot?.snapshot?.(() => klon(U));

async function start(alt) {
  if (alt && alt.v === U.v) U = { ...U, ...alt }; if (U.sheet?.typ === 'ferien' && !U.sheet.erg) U.sheet = null; // eine laufende Suche übersteht keine neue Version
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
    else if (k === 'gesehen') D.gesehen = snap.exists ? snap.data().gesehen || 0 : 0;
    else D[k] = snap.docs.map(x => ({ ...x.data(), id: x.id }));
    if (!bereit && (soll.every(x => da.has(x)) || (!echt && D.cfg && D.basis.length))) bereit = true;
    neueDaten();
  };
  const weg = e => { clearTimeout(uhr); console.error(e); stand = 'Die Verbindung ist unterbrochen. Bitte lade die Seite neu.'; zeichne(); };
  db.doc('config/plan').onSnapshot(fertig('cfg'), weg); db.doc('ferien/nrw').onSnapshot(fertig('ferien'), weg);
  for (const [k, c] of [['basis', 'grundplan'], ['vor', 'vorschlaege'], ['kom', 'kommentare'], ['not', 'notizen'], ['zu', 'schliesstage']]) db.collection(c).onSnapshot(fertig(k), weg);
  if (uid) { db.doc(`data/users/${uid}/wunsch`).onSnapshot(fertig('wunsch'), weg); db.doc(`data/users/${uid}/stand`).onSnapshot(fertig('gesehen'), weg); db.doc(`data/users/${uid}/arbeit`).onSnapshot(fertig('arbeit'), weg); }
}
if (heim) { heim.beiNeuem = () => { if (bereit) neueDaten(); }; heim.beiZiel = t => { if (U.sheet && !tippt()) schliesse(); AKT.tab(t); }; } // beiZiel: Jemand hat auf eine Mitteilung getippt
const hot = window.claude?.hot; hot?.ready ? hot.ready(start) : start(hot?.data);
}
/* Fassung 65720492d19a */
