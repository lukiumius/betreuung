/* Eigenständige Fassung: Was die App sonst von Claude bekommt (window.claude), kommt hier aus unserer Datenbank bei Supabase.
   Dazu gibt es, was nur hier nötig ist (window.heim): Gerät mit Code anmelden, Mitteilungen, Geräte, Ferientermine aus dem Netz.
   Ein Gerät weist sich mit einem langen Zufallsschlüssel aus. Den kennt nur es selbst, in der Datenbank steht seine Prüfsumme.
   Im Speicher des Geräts liegen unter betreuung.*:
     geraet    der Schlüssel, neu = der Schlüssel, solange die Anmeldung noch läuft
     stand     der letzte Stand der Daten, für Zeiten ohne Netz
     offen     ein Wunschplan, der noch nicht gespeichert werden konnte
     ansicht   der Bildschirm und die Stelle darauf, wenn sich die Seite wegen einer neuen Fassung neu lädt */
{
const DATENBANK = 'https://pbonridvrltwbnzkdkzo.supabase.co', SCHLUESSEL = 'sb_publishable_Cwexxnb268C7aGqmiJAs7g_a9w_3rjD', $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hole = k => { try { return JSON.parse(localStorage.getItem('betreuung.' + k)); } catch { return null; } };
const lege = (k, v) => { try { if (v == null) localStorage.removeItem('betreuung.' + k); else localStorage.setItem('betreuung.' + k, JSON.stringify(v)); } catch (e) { console.warn('Speicher des Geräts', e); } };

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const SAFARI = /Version\/.*Safari\//.test(navigator.userAgent); // Nicht in Chrome auf dem iPhone und nicht im Fenster einer anderen App
const ALSAPP = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const VERSION = +(/\d+/.exec($('header small')?.textContent) || [0])[0]; // steht im Kopf der Seite, bauen.mjs zählt sie weiter
const GERAET = /iPhone/.test(navigator.userAgent) ? 'iPhone' : IPHONE ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android-Handy' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows-Rechner' : 'Gerät';

/* ---------- Verbindung zur Datenbank ----------
   z = der letzte bekannte Stand {stand, person, doks, geraete, andere_push, push_schluessel}, frisch = er kam in dieser Sitzung vom Server */
let geraet = hole('geraet'), z = geraet ? hole('stand') : null, frisch = false, uhr, unterwegs = null, gibFrei;
const da = new Promise(f => { gibFrei = f; }), hoerer = new Set(); if (z) gibFrei(); // da = ein Stand ist bekannt, notfalls der gespeicherte
const fehler = (code, text) => Object.assign(new Error(text), { code });

async function ruf(fn, args) {
  let r;
  try { r = await fetch(`${DATENBANK}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store', headers: { apikey: SCHLUESSEL, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout?.(15000) }); }
  catch { throw fehler('offline', 'Keine Verbindung'); }
  const b = await r.json().catch(() => null); if (r.ok) return b;
  if (b?.code === 'PT401') { vergiss('Dieses Gerät ist abgemeldet. Mit einem neuen Code kannst du es wieder anmelden.'); throw fehler('abgemeldet', b.message); }
  throw fehler({ PT403: 'verboten', PT404: 'geaendert', PT409: 'geaendert', PT507: 'quota_exceeded' }[b?.code] || 'offline', b?.message || `Fehler ${r.status}`);
}
function nimm(neu) {
  if (!neu.gleich) { if (frisch && z && neu.stand < z.stand) return; z = neu; lege('stand', z); } // Eine ältere Antwort kann eine neuere überholen
  frisch = true; gibFrei(); const weiteste = Math.max(...z.geraete.map(g => g.version || 0)); if (weiteste > VERSION && weiteste !== gehoert) { gehoert = weiteste; sieNach(0); } // Ein anderes Gerät ist schon weiter
  if (document.body.classList.contains('ein')) return; // Solange eine Anleitung zu sehen ist, malt die App nicht darüber
  hoerer.forEach(zeig); heim.beiNeuem?.();
}
const frag = () => unterwegs ||= ruf('kal_lesen', { geraet, seit: z ? z.stand : null, version: VERSION || null }).then(nimm).finally(() => { unterwegs = null; });
const still = () => geraet ? frag().catch(() => {}) : null;
// Solange die App zu sehen ist, fragt sie alle 15 Sekunden nach Neuem. Hat sie noch keine Verbindung, öfter. Nach einer neuen Fassung sieht sie alle zehn Minuten.
function takt() { clearTimeout(uhr); uhr = setTimeout(async () => { if (document.visibilityState === 'visible') { await still(); sieNach(6e5); } takt(); }, frisch ? 15000 : 4000); }
let gehoert = 0, nachgesehen = Date.now(); // beim Öffnen sieht der Browser selbst nach
function sieNach(abstand) { if (Date.now() - nachgesehen < abstand) return; nachgesehen = Date.now(); navigator.serviceWorker?.ready.then(r => r.update()).catch(() => {}); }
const schreib = async (op, pfad, daten = null) => { const alt = z.doks[pfad]; nimm(await ruf('kal_schreiben', { geraet, ops: [{ op, pfad, daten, ...(alt && pfad.startsWith('vorschlaege/') ? { wenn: alt.at } : {}) }] })); }; // wenn: gilt nur für die Fassung, die zu sehen war

// Dieselbe Schnittstelle wie die Datenbank in Claude: Wer zuhört, bekommt erst den gespeicherten Stand, dann jede Änderung.
const meta = () => ({ fromCache: !frisch, hasPendingWrites: false }), snap = (p, v) => ({ id: p.split('/').pop(), exists: v !== undefined, data: () => v && structuredClone(v), metadata: meta() });
const zeig = h => { if (!z) return; const v = h.lies(), k = JSON.stringify([frisch, v]); if (k !== h.alt) { h.alt = k; h.next(h.mach(v)); } };
const horch = h => { hoerer.add(h); queueMicrotask(() => zeig(h)); return () => hoerer.delete(h); };
const doc = p => ({ id: p.split('/').pop(), path: p, get: async () => { await frag(); return snap(p, z.doks[p]); }, set: v => schreib('set', p, v), update: v => schreib('merge', p, v), delete: () => schreib('delete', p), onSnapshot: next => horch({ lies: () => z.doks[p], mach: v => snap(p, v), next }) });
const collection = c => ({ path: c, doc: x => doc(`${c}/${x}`), onSnapshot: next => horch({ lies: () => Object.entries(z.doks).filter(([p]) => p.startsWith(c + '/')).sort(([x], [y]) => x < y ? -1 : 1), mach: l => ({ docs: l.map(([p, v]) => snap(p, v)), size: l.length, empty: !l.length, metadata: meta() }), next }) });

let ansicht = null, weiter; const angemeldet = new Promise(f => { weiter = f; });
window.claude = {
  use: async n => { await da; return { db: { doc, collection }, user: { id: async () => z.person, isOwner: async () => z.person === 'a', canEdit: async () => true } }[n] || null; },
  hot: {
    ready: f => angemeldet.then(() => { const a = hole('ansicht'), o = hole('offen'), ziel = holZiel(); lege('ansicht', null); f({ v: 4, ...(a || {}), ...(o ? { w: o } : {}), ...(ziel ? { tab: ziel, sheet: null, oben: null } : {}) }); }),
    snapshot: f => { ansicht = f(); lege('offen', ansicht.w); }
  }
};

/* ---------- Mitteilungen ---------- */
const kannPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const dieses = () => z?.geraete.find(g => g.dieses);
async function pushAn(gefragt) { // Muss direkt aus einem Tipp kommen, sonst fragt das iPhone nicht
  if (!gefragt && await Notification.requestPermission() !== 'granted') return false;
  const { pushManager: pm } = await navigator.serviceWorker.ready, o = { userVisibleOnly: true, applicationServerKey: bytes(z.push_schluessel) };
  let abo = await pm.getSubscription(); if (!abo) try { abo = await pm.subscribe(o); } catch (e) { if (e.name !== 'InvalidStateError') throw e; await (await pm.getSubscription())?.unsubscribe(); abo = await pm.subscribe(o); }
  nimm(await ruf('kal_mitteilungen', { geraet, abo: abo.toJSON() })); return true;
}
async function pushAus() { nimm(await ruf('kal_mitteilungen', { geraet, abo: null })); const r = await navigator.serviceWorker.ready; await (await r.pushManager.getSubscription())?.unsubscribe(); }
// Beim Start nachsehen, ob das Gerät noch dort angemeldet ist, wo die Datenbank hinschickt. Manche Geräte bekommen mit der Zeit eine neue Adresse.
async function pushPruefen() {
  if (!kannPush || Notification.permission !== 'granted' || !dieses()?.push) return;
  const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription(), alt = hole('abo');
  if (!abo || alt !== abo.endpoint) { await pushAn(true); lege('abo', (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.endpoint); }
}

/* ---------- Ferientermine ---------- */
async function ferien(heute) { // Offene Schnittstelle OpenHolidays, höchstens drei Jahre je Anfrage. Über die Familie steht nichts darin.
  const tag = n => new Date(Date.parse(heute) + n * 864e5).toISOString().slice(0, 10), arten = { Osterferien: 'ostern', Pfingstferien: 'pfingsten', Sommerferien: 'sommer', Herbstferien: 'herbst', Weihnachtsferien: 'weihnachten' };
  const hol = async (von, bis) => { const r = await fetch(`https://openholidaysapi.org/SchoolHolidays?countryIsoCode=DE&subdivisionCode=DE-NW&languageIsoCode=DE&validFrom=${von}&validTo=${bis}`, { credentials: 'omit', signal: AbortSignal.timeout?.(15000) }); if (!r.ok) throw new Error(`Ferien: ${r.status}`); return r.json(); };
  const l = (await Promise.all([hol(tag(0), tag(1090)), hol(tag(1091), tag(2180))])).flat();
  return { ferien: l.map(f => ({ art: arten[f.name?.[0]?.text], von: f.startDate, bis: f.endDate })), quellen: ['https://www.openholidaysapi.org/', 'https://bass.schule.nrw/Inhalt/191.htm'] };
}

const bloecke = (c, still) => `<span class="code" ${still ? 'aria-hidden="true"' : `role="img" aria-label="${esc(vier(c))}"`}>${Array.from({ length: 8 }, (_, i) => `<i class="${i < 4 ? 'a' : 'b'}${c[i] ? '' : ' leer'}">${esc(c[i] || '')}</i>`).join('')}</span>`, vier = c => `${c.slice(0, 4)} ${c.slice(4)}`;
const heim = window.heim = {
  version: VERSION, geraete: () => z?.geraete || [], anderePush: () => !!z?.andere_push, bloecke, vier, ferien, pushAus,
  // an, aus, gesperrt, startbildschirm = geht auf dem iPhone erst von dort, nie = dieser Browser kann es nicht
  push: () => !kannPush ? IPHONE && !ALSAPP ? 'startbildschirm' : 'nie' : Notification.permission === 'denied' ? 'gesperrt' : dieses()?.push ? 'an' : 'aus',
  pushAn: async () => { const ok = await pushAn(); if (ok) lege('abo', (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.endpoint); return ok; },
  einladen: async fuer => { const { code } = await ruf('kal_einladen', { geraet, fuer }); return { code, link: `${location.origin}${location.pathname}#code=${code}` }; },
  abmelden: async id => { const r = await ruf('kal_abmelden', { geraet, welches: id }); if (r.weg) vergiss('Dieses Gerät ist abgemeldet.'); else nimm(r); },
  // Das iPhone speichert Safari und die App auf dem Startbildschirm getrennt. Darum braucht sie einen eigenen Code.
  startbildschirm: async () => { code = (await heim.einladen(z.person)).code; history.replaceState(null, '', '#code=' + code); seite('startbildschirm'); }, beiNeuem: null, beiZiel: null
};

/* ---------- Anmelden ---------- */
const codeImLink = () => (/^#code=(\d{8})$/.exec(location.hash) || [])[1] || '';
const holZiel = () => { const t = (/^#(kalender|ferien|vorschlaege|hilfe)$/.exec(location.hash) || [])[1]; if (location.hash) history.replaceState(null, '', location.pathname + location.search); return t; };
const BILD = { teilen: '<path d="M12 14.500V3.500M8 7l4-4 4 4M8 10.500H6.500v10h11v-10H16"/>', dazu: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>', haken: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', kompass: '<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>' }, ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${BILD[n]}</svg>`;
let code = codeImLink(), laeuft = false;
const name = p => z?.doks['config/plan']?.names?.[p] || '';
const SEITEN = {
  // Auf dem iPhone gehen Mitteilungen nur in Apps auf dem Startbildschirm. Die Namen der Knöpfe unterscheiden sich je nach iOS, darum steht hier nur, was überall passt.
  startbildschirm: () => `<h2 tabindex="-1">Leg den Kalender auf deinen Startbildschirm</h2><p>Dann öffnest du ihn wie jede andere App, und er kann sich melden, wenn es etwas Neues gibt.</p>
    <ol class="schritte">${SAFARI ? '' : `<li>${ic('kompass')}<span><b>Öffne diese Seite zuerst in Safari.</b> Kopiere dafür den Link und füge ihn dort oben ein. <button class="link" data-heim="link">Link kopieren</button></span></li>`}<li>${ic('teilen')}<span>Tippe in Safari auf <b>Teilen</b>. Siehst du das Zeichen nicht, tippe zuerst auf die drei Punkte neben der Adresse.</span></li>
    <li>${ic('dazu')}<span>Wische ein Stück nach unten und tippe auf den Eintrag mit <b>Home-Bildschirm</b>.</span></li>
    <li>${ic('haken')}<span>Lass „Als Web-App öffnen“ an und tippe auf <b>Hinzufügen</b>.</span></li>
    <li><img src="symbol-180.png" alt="" width="52" height="52"><span>Öffne jetzt <b>Betreuung</b> auf deinem Startbildschirm.${code ? ' Fragt der Kalender nach deinem Code, ist es dieser:' : ''}</span></li></ol>${code ? bloecke(code) : ''}
    ${geraet ? '<button class="btn" data-heim="zurueck">Zurück zum Kalender</button>' : `${code ? '<button class="btn" data-heim="kopieren">Code kopieren</button>' : ''}<button class="link" data-heim="code">Lieber hier im Browser weitermachen</button>`}`,
  code: () => `<h2 tabindex="-1">Gib deinen Code ein</h2><p>Er steht in deiner Einladung und hat acht Ziffern. Danach bleibt dieses Gerät angemeldet.</p>
    <form><label class="feld"><input id="code" aria-label="Code" inputmode="numeric" autocomplete="one-time-code" value="${code ? vier(code) : ''}"><span id="bloecke">${bloecke(code, true)}</span></label>
    <p class="fehl" role="alert">${esc(meldung)}</p><button class="btn voll" id="los"${code.length === 8 ? '' : ' disabled'}>Los geht’s</button>${navigator.clipboard?.readText && ALSAPP ? '<button type="button" class="btn" data-heim="einsetzen">Kopierten Code einsetzen</button>' : ''}</form>
    <p class="mut">Du hast keinen Code? Frag die Person, die den Kalender eingerichtet hat.</p>`,
  mitteilungen: () => `<h2 tabindex="-1">Hallo ${esc(name(z.person))}!</h2><p>Soll sich dein ${GERAET} melden, wenn ${esc(name(z.person === 'a' ? 'b' : 'a'))} etwas vorschlägt oder dir antwortet?</p>
    <p class="fehl" role="alert"></p><button class="btn voll" data-heim="ja">Ja, gern</button><button class="btn" data-heim="nein">Nein, danke</button><p class="mut">Unter Hilfe kannst du das jederzeit ändern.</p>`
};
let meldung = '';
function seite(n) { document.body.classList.add('ein'); $('#bar').hidden = true; const m = $('#main'); m.innerHTML = `<div class="anmelden">${SEITEN[n]()}</div>`; m.scrollTop = 0; m.querySelector('h2').focus({ preventScroll: true }); if (n === 'startbildschirm' && code) $('link[rel=manifest]').href = 'einladung.webmanifest'; }
const sagFehler = t => { const e = $('.anmelden .fehl'); if (e) e.textContent = t; };
function vergiss(text) { // Von diesem Gerät verschwindet alles, auch der gespeicherte Stand
  geraet = z = null; for (const k of ['geraet', 'neu', 'stand', 'offen', 'ansicht', 'abo']) lege(k, null); try { sessionStorage.setItem('betreuung.meldung', text); } catch { }
  navigator.serviceWorker?.getRegistration().then(r => r?.pushManager?.getSubscription()).then(a => a?.unsubscribe()).catch(() => {}).finally(() => location.replace(location.pathname));
}
async function trittBei() {
  if (laeuft || code.length !== 8) return; laeuft = true; sagFehler(''); $('#los').disabled = true;
  try {
    // Der Schlüssel entsteht hier. Geht die Antwort unterwegs verloren, klappt es mit demselben Code und Schlüssel noch einmal.
    const neu = hole('neu') || [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); lege('neu', neu);
    const r = await ruf('kal_beitreten', { code, geraet: neu, name: GERAET });
    if (r.fehler) return sagFehler(r.fehler === 'zuviel' ? 'Das waren zu viele Versuche. Bitte probiere es in einer Stunde noch einmal.' : 'Dieser Code stimmt nicht, wurde schon benutzt oder ist abgelaufen. Bitte lass dir einen neuen geben.');
    geraet = neu; lege('geraet', geraet); lege('neu', null); code = ''; navigator.storage?.persist?.().catch(() => {}); if (location.hash) history.replaceState(null, '', location.pathname);
    await frag().catch(() => {}); if (kannPush && z?.push_schluessel && Notification.permission !== 'denied') seite('mitteilungen'); else starte();
  } catch (e) { console.warn(e); sagFehler(e.code === 'offline' ? 'Gerade gibt es keine Verbindung. Bitte probiere es noch einmal.' : 'Das hat nicht geklappt. Bitte probiere es noch einmal.'); }
  finally { laeuft = false; const b = $('#los'); if (b) b.disabled = code.length !== 8; }
}
function starte() { document.body.classList.remove('ein'); $('#main').innerHTML = '<p class="leer">Der Kalender wird geladen …</p>'; weiter(); takt(); }
const setzeCode = v => { code = v.replace(/\D/g, '').slice(0, 8); const f = $('#code'), neu = code.length > 4 ? vier(code) : code; if (f.value !== neu) f.value = neu; $('#bloecke').innerHTML = bloecke(code, true); $('#los').disabled = code.length !== 8; };
const TU = {
  code: () => seite('code'), zurueck: () => location.replace(location.pathname),
  kopieren: async b => { try { await navigator.clipboard.writeText(vier(code)); b.textContent = 'Code kopiert'; } catch { b.textContent = 'Bitte merk dir den Code'; } },
  link: async b => { try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link kopiert'; } catch { b.textContent = 'Bitte kopiere die Adresse von Hand'; } },
  einsetzen: async () => { try { setzeCode(await navigator.clipboard.readText()); } catch { sagFehler('Das hat nicht geklappt. Bitte tippe den Code ein.'); } },
  ja: async b => { b.disabled = true; try { await heim.pushAn(); starte(); } catch (e) { console.warn(e); b.disabled = false; sagFehler('Das hat gerade nicht geklappt. Du kannst es unter Hilfe später noch einmal versuchen.'); } }, nein: () => starte()
};
document.addEventListener('click', e => { const b = e.target.closest('[data-heim]'); if (b) TU[b.dataset.heim](b); });
document.addEventListener('input', e => { if (e.target.id === 'code') setzeCode(e.target.value); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.closest('.anmelden')) trittBei(); });

/* ---------- Start ---------- */
if ('serviceWorker' in navigator) {
  const hatte = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('Ohne Netz geht es auf diesem Gerät nicht', e));
  // Eine neue Fassung ist da: Einmal neu laden, der Bildschirm bleibt, wie er war
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hatte) return; if (ansicht) lege('ansicht', { ...ansicht, oben: heim.stelle?.() }); location.reload(); });
  navigator.serviceWorker.addEventListener('message', e => { still(); if (e.data?.ziel) location.hash = new URL(e.data.ziel, location.href).hash; });
}
addEventListener('online', still); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { still(); sieNach(6e4); } });
addEventListener('hashchange', () => { const c = codeImLink(); if (!geraet && c) { code = c; seite('code'); return; } const t = holZiel(); if (t && geraet) { still(); heim.beiZiel?.(t); } });
try { meldung = sessionStorage.getItem('betreuung.meldung') || ''; sessionStorage.removeItem('betreuung.meldung'); } catch { }
if (geraet) { if (codeImLink()) history.replaceState(null, '', location.pathname); starte(); still()?.then(() => pushPruefen()).catch(e => console.warn('Mitteilungen', e)); }
else seite(IPHONE && !ALSAPP && !meldung ? 'startbildschirm' : 'code');
}
/* Fassung 575cef807c25 */
