/* Rechenkern des Betreuungskalenders: Datum, Ferien, Rhythmus, Vorschläge.
   Ohne Oberfläche und ohne Datenbank, damit er sich einzeln testen lässt (test/plan.test.cjs).
   Personen heißen intern immer "a" (Eigentümer der App) und "b" (eingeladener Elternteil). */
(function (root) {
  const TAG = 864e5, WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const WTL = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const MONK = ['Jan.', 'Feb.', 'März', 'April', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
  const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  // Datumsangaben sind immer Text "2027-03-01"; gerechnet wird in UTC, damit die Zeitumstellung nichts verschiebt.
  const ms = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const add = (s, n) => iso(ms(s) + n * TAG);
  const diff = (a, b) => Math.round((ms(a) - ms(b)) / TAG);
  const dow = s => (new Date(ms(s)).getUTCDay() + 6) % 7;
  const monday = s => add(s, -dow(s));
  const range = (a, b) => { const r = []; for (let s = a; s <= b; s = add(s, 1)) r.push(s); return r; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const lang = s => `${WTL[dow(s)]}, ${+s.slice(8)}. ${MON[+s.slice(5, 7) - 1]}`;
  const vonBis = (a, b, knapp) => { // "1. bis 7. November", knapp: "1. bis 7. Nov."
    const m = s => (knapp ? MONK : MON)[+s.slice(5, 7) - 1], t = s => `${+s.slice(8)}.`;
    return a === b ? `${t(a)} ${m(a)}` : `${t(a)}${a.slice(0, 7) === b.slice(0, 7) ? '' : ' ' + m(a)} bis ${t(b)} ${m(b)}`;
  };
  const datum = s => `${+s.slice(8)}. ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;

  function ostern(y) {
    const a = y % 19, b = y / 100 | 0, c = y % 100, d = b / 4 | 0, e = b % 4, f = (b + 8) / 25 | 0, g = (b - f + 1) / 3 | 0,
      h = (19 * a + b - d - g + 15) % 30, i = c / 4 | 0, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114;
    return `${y}-${String(n / 31 | 0).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`;
  }
  const ftCache = {};
  function feiertag(s) {
    const y = +s.slice(0, 4);
    if (!ftCache[y]) {
      const o = ostern(y);
      ftCache[y] = {
        [`${y}-01-01`]: 'Neujahr', [add(o, -2)]: 'Karfreitag', [o]: 'Ostersonntag', [add(o, 1)]: 'Ostermontag', [`${y}-05-01`]: 'Tag der Arbeit',
        [add(o, 39)]: 'Christi Himmelfahrt', [add(o, 49)]: 'Pfingstsonntag', [add(o, 50)]: 'Pfingstmontag', [add(o, 60)]: 'Fronleichnam',
        [`${y}-10-03`]: 'Tag der Deutschen Einheit', [`${y}-11-01`]: 'Allerheiligen', [`${y}-12-25`]: '1. Weihnachtstag', [`${y}-12-26`]: '2. Weihnachtstag'
      };
    }
    return ftCache[y][s] || '';
  }

  // Ferienordnung NRW bis 2029/30, Quelle: https://bass.schule.nrw/Inhalt/191.htm
  const FERIEN = [
    ['weihnachten-2026', 'Weihnachtsferien 2026/27', '2026-12-23', '2027-01-06'],
    ['ostern-2027', 'Osterferien 2027', '2027-03-22', '2027-04-03'],
    ['pfingsten-2027', 'Pfingstferientag 2027', '2027-05-18', '2027-05-18'],
    ['sommer-2027', 'Sommerferien 2027', '2027-07-19', '2027-08-31'],
    ['herbst-2027', 'Herbstferien 2027', '2027-10-23', '2027-11-06'],
    ['weihnachten-2027', 'Weihnachtsferien 2027/28', '2027-12-24', '2028-01-08'],
    ['ostern-2028', 'Osterferien 2028', '2028-04-10', '2028-04-22'],
    ['sommer-2028', 'Sommerferien 2028', '2028-07-10', '2028-08-22'],
    ['herbst-2028', 'Herbstferien 2028', '2028-10-23', '2028-11-04'],
    ['weihnachten-2028', 'Weihnachtsferien 2028/29', '2028-12-21', '2029-01-05'],
    ['ostern-2029', 'Osterferien 2029', '2029-03-26', '2029-04-07'],
    ['pfingsten-2029', 'Pfingstferientag 2029', '2029-05-22', '2029-05-22'],
    ['sommer-2029', 'Sommerferien 2029', '2029-07-02', '2029-08-14'],
    ['herbst-2029', 'Herbstferien 2029', '2029-10-15', '2029-10-27'],
    ['weihnachten-2029', 'Weihnachtsferien 2029/30', '2029-12-20', '2030-01-04'],
    ['ostern-2030', 'Osterferien 2030', '2030-04-15', '2030-04-27']
  ].map(([id, name, from, to]) => ({ id, name, from, to }));
  // Die Ferien aus Sicht des Kindes: Ist die Kita schon vor den Sommerferien zu Ende, beginnen sie am nächsten Werktag. Beginnt die Schule für das Kind erst mit seiner Einschulung, dauern sie bis dahin.
  // cfg.ferien = später dazugekommene oder geänderte Termine, sie stechen die Liste oben.
  function ferienliste({ kitaBis, schuleAb, ferien }) {
    const neu = ferien || [], alle = neu.length ? [...FERIEN.filter(f => !neu.some(x => x.id === f.id)), ...neu].sort((x, y) => x.from < y.from ? -1 : 1) : FERIEN;
    if (!kitaBis || !schuleAb) return alle;
    const ab = add(kitaBis, dow(kitaBis) > 3 ? 7 - dow(kitaBis) : 1), bis = add(schuleAb, -1);
    return alle.map(f => f.from < schuleAb && schuleAb <= add(f.to, 14) && (ab < f.from || bis > f.to) ? { ...f, ...(ab < f.from ? { from: ab, kitaBis } : {}), to: bis > f.to ? bis : f.to } : f);
  }

  /* Termine aus dem Netz prüfen, bevor sie jemand zu sehen bekommt: Nur echte Daten, die nach Monat und Länge zu den Ferien passen.
     liste = [{art, von, bis}], ab = Ferien, die davor enden, bleiben. Unterschiede nur am Wochenende oder an Feiertagen zählen nicht. */
  const ARTEN = { ostern: [[3, 4], 10, 21, 'Osterferien'], pfingsten: [[5, 6], 1, 14, 'Pfingstferien'], sommer: [[6, 7, 8], 35, 52, 'Sommerferien'], herbst: [[9, 10], 5, 18, 'Herbstferien'], weihnachten: [[12], 9, 21, 'Weihnachtsferien'] };
  function pruefeFerien(liste, cfg, ab) {
    const bekannt = ferienliste({ ferien: cfg.ferien }), neu = [], anders = [], echt = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(ms(s)) && iso(ms(s)) === s;
    const werktage = f => range(f.from, f.to).filter(s => dow(s) < 5 && !feiertag(s)).join();
    for (const x of Array.isArray(liste) ? liste : []) {
      const art = x && Object.hasOwn(ARTEN, x.art) && ARTEN[x.art]; if (!art || !echt(x.von) || !echt(x.bis)) continue;
      const y = +x.von.slice(0, 4), n = diff(x.bis, x.von) + 1, o = ostern(y), id = `${x.art}-${y}`;
      if (!art[0].includes(+x.von.slice(5, 7)) || n < art[1] || n > art[2] || y > +ab.slice(0, 4) + 12 || x.bis < ab || x.art === 'ostern' && !(x.von <= o && o <= x.bis) || [...neu, ...anders].some(f => f.id === id)) continue;
      const f = { id, name: `${n === 1 ? 'Pfingstferientag' : art[3]} ${y}${x.art === 'weihnachten' ? '/' + String(y + 1).slice(2) : ''}`, from: x.von, to: x.bis }, alt = bekannt.find(b => b.id === id);
      if (!alt) neu.push(f); else if (werktage(alt) !== werktage(f)) anders.push(f);
    }
    return { neu, anders };
  }

  const STANDARD = {
    child: 'Kind', names: { a: 'Elternteil A', b: 'Elternteil B' }, omas: { a: 'Oma A', b: 'Oma B' },
    kitaBis: '', schuleAb: '',
    zeiten: { kita: ['8:00', '15:20'], schule: ['8:00', '16:00'] }, // wann wir bringen und abholen
    oeffnung: { kita: ['', ''], schule: ['', ''] }, // wann dort jemand auf das Kind aufpasst: von, bis
    urlaub: { a: 30, b: 30 }, arbeitstage: { a: [0, 1, 2, 3, 4], b: [0, 1, 2, 3, 4] }
  };
  function config(c) {
    c = c || {};
    const z = { ...STANDARD, ...c };
    for (const k of ['names', 'omas', 'zeiten', 'oeffnung', 'urlaub', 'arbeitstage']) z[k] = { ...STANDARD[k], ...(c[k] || {}) };
    return z;
  }
  const ort = (s, cfg) => cfg.schuleAb && s >= cfg.schuleAb ? 'schule' : !cfg.kitaBis || s <= cfg.kitaBis ? 'kita' : '';

  /* Takte für die normale Woche: Neun Arten, die Zeit zur Hälfte zu teilen, grob von kurzen zu langen Abständen. pat = Nächte ab Montag, dann von vorn. Zwei Wochen, oder vier, wenn es vorher nicht aufgeht.
     name, gut und denk gelten auch, wenn die Personen getauscht sind oder der Takt an einem anderen Tag beginnt. tage = hängt an den Wochentagen und lässt sich darum nicht schieben.
     Dass kurze Abstände jüngeren Kindern helfen, steht zum Beispiel in der Broschüre „Wechselmodell“ des VAMV Berlin von 2021, Seite 13. */
  const MUSTER = {
    taeglich: { kurz: 'Jeden Tag', name: 'Jede Nacht woanders', pat: 'ab'.repeat(7), gut: 'Das Kind sieht beide jeden Tag.', denk: 'Jeden Tag packen und umziehen ist sehr unruhig.' },
    zwei: { kurz: 'Alle 2 Tage', name: 'Zwei Tage hier, zwei Tage dort', pat: 'aabb'.repeat(7), gut: 'Beide sind oft da, und niemand wartet lange.', denk: 'Die Tage verschieben sich jede Woche. Das passt schwer zu Arbeit, Hobbys und Verabredungen.' },
    rotierend: { kurz: '2-2-3', name: 'Zwei Tage hier, zwei dort, drei hier, dann andersherum', pat: 'aabbaaabbaabbb', gut: 'Beide sind oft da. Für jüngere Kinder ist das häufig leichter.', denk: 'Es gibt viele Wechsel, und jede Woche sieht anders aus als die davor.' },
    geteilt: { kurz: '3-4-4-3', name: 'Drei Tage hier, vier dort, vier hier, drei dort', pat: 'bbaaaabbbaaabb', gut: 'Sechs Tage der Woche sind immer gleich. Nur einer wechselt.', denk: 'Die Wochenenden wechseln sich nie ab: Sie sind geteilt oder immer bei derselben Person.' },
    fest: { kurz: '2-2-5-5', name: 'Zwei Tage hier, zwei dort, fünf hier, fünf dort', pat: 'bbaaaaabbaabbb', gut: 'Vier Tage der Woche sind immer gleich. Das passt gut zu festen Arbeitstagen und Hobbys.', denk: 'Einmal in zwei Wochen dauert es fünf Nächte bis zum Wiedersehen.' },
    wochenende: { kurz: 'Festes Wochenende', name: 'Das Wochenende ist immer bei derselben Person', pat: 'bbabaaabbbbaaa', tage: true, gut: 'Das hilft, wenn jemand am Wochenende arbeitet.', denk: 'Eine Person hat fast nur Freizeit mit dem Kind, die andere fast nur Alltag.' },
    besuch: { kurz: '7-7 mit Besuch', name: 'Eine Woche hier, eine Woche dort, jeweils mit einer Besuchsnacht', pat: 'aabaaaabbabbbb', gut: 'Fast ganze Wochen, und trotzdem wartet niemand länger als vier Nächte.', denk: 'Die Besuchsnacht bringt jede Woche zwei Wechsel mehr.' },
    woche: { kurz: '7-7', name: 'Eine Woche hier, eine Woche dort', pat: 'aaaaaaabbbbbbb', gut: 'Nur ein Wechsel in der Woche. Das bringt Ruhe in den Alltag.', denk: 'Sieben Nächte bis zum Wiedersehen sind für jüngere Kinder lang.' },
    vierzehn: { kurz: '14-14', name: 'Zwei Wochen hier, zwei Wochen dort', pat: 'a'.repeat(14) + 'b'.repeat(14), gut: 'Das Kind packt sehr selten. Das hilft, wenn die Wege weit sind.', denk: 'Zwei Wochen bis zum Wiedersehen sind sehr lang, vor allem für jüngere Kinder.' }
  };
  const tausche = pat => [...pat].map(p => p === 'a' ? 'b' : 'a').join(''); // die Personen
  const schieb = (pat, n) => { const k = ((n % pat.length) + pat.length) % pat.length; return pat.slice(pat.length - k) + pat.slice(0, pat.length - k); }; // alles n Nächte später
  const varianten = pat => pat.match(/.{7}/g).map((_, i) => schieb(pat, 7 * i)).flatMap(x => [x, tausche(x)]); // andere Personen, andere Wochen, dieselben Wochentage
  // Welcher Takt ist das? Auch getauscht und geschoben bleibt er derselbe.
  function modell(pat = '') {
    const p = pat.length === 28 && pat.slice(0, 14) === pat.slice(14) ? pat.slice(0, 14) : pat;
    return Object.keys(MUSTER).find(k => { const m = MUSTER[k], l = [m.pat, tausche(m.pat)]; return m.pat.length === p.length && [...p].some((_, i) => !(m.tage && i % 7) && l.includes(schieb(p, i))); }) || '';
  }
  // Die Fassung eines Takts, bei der sich gegenüber dem Rhythmus jetzt am wenigsten ändert
  const passend = (pat, jetzt) => { const vier = x => x.repeat(28 / x.length), da = vier(jetzt), gleich = x => [...vier(x)].filter((p, i) => p === da[i]).length; return varianten(pat).reduce((x, y) => gleich(y) > gleich(x) ? y : x); };
  // Wie oft wird in zwei Wochen gewechselt, und wie viele Nächte sind es höchstens am Stück?
  function takt(pat) {
    const n = pat.length, l = pat + pat; let k = 0, laengste = 0;
    for (let i = 0; i < 2 * n; i++) { k = l[i] === l[i - 1] ? k + 1 : 1; laengste = Math.max(laengste, k); }
    return { wechsel: [...pat].filter((p, i) => p !== l[i + n - 1]).length * 14 / n, laengste };
  }
  /* Was heißt ein Takt im Alltag? fest = wer die Wochentage von Montag bis Sonntag immer hat, '' = wechselt. direkt = so viele Übergaben in zwei Wochen sind am Samstag oder Sonntag,
     also ohne Kita oder Schule dazwischen. geteilt = Anteil der Wochenenden, an denen das passiert. we = 'geteilt' oder ganze Wochenenden: 'a', 'b' = immer dieselbe Person,
     'wechsel' = im Wechsel, 'paar' = immer zwei nacheinander, 'gemischt' = mal so, mal so. */
  function merkmale(pat) {
    const n = pat.length, w = [...Array(n / 7).keys()], geteilt = w.filter(k => pat[7 * k + 4] !== pat[7 * k + 5] || pat[7 * k + 5] !== pat[7 * k + 6]).length / w.length, wer = w.map(k => pat[7 * k + 4]);
    return { ...takt(pat), fest: WT.map((_, i) => w.every(k => pat[7 * k + i] === pat[i]) ? pat[i] : ''), direkt: [...pat].filter((p, i) => i % 7 > 4 && p !== pat[i - 1]).length * 14 / n, geteilt,
      we: geteilt ? 'geteilt' : new Set(wer).size === 1 ? wer[0] : { 1: 'wechsel', 2: 'paar' }[takt(wer.join('')).laengste] || 'gemischt' };
  }
  // Eine Nacht im Takt: p = bei wem, ist heute Wechsel, die wievielte Nacht am Stück von wie vielen, und wie oft wurde seit dem ersten Tag gewechselt?
  function nacht(pat, i) {
    const n = pat.length, q = k => pat[((k % n) + n) % n], p = q(i); let her = 0, hin = 0;
    while (her < n && q(i - her - 1) === p) her++; while (hin < n && q(i + hin + 1) === p) hin++;
    return { p, wechsel: !her, nacht: her + 1, von: her + hin + 1, bisher: [...Array(i + 1).keys()].filter(k => q(k) !== q(k - 1)).length };
  }

  /* Ein Vorschlag trägt entweder r = {from, pat} (Rhythmus, 14 oder 28 Nächte ab Montag)
     oder d = {"2027-11-02": {n: "a", c: "a"}, …}: n = bei wem das Kind schläft, c = wer tagsüber betreut
     (a, b = Elternteil mit Urlaub, g = Ganztag, oa, ob = Oma). Auch n kann eine Oma sein: Dann ist das Kind ganz dort, und beide Eltern haben frei.
     Der Wert z steht für gemeinsame Tage: c = "z" heißt mit beiden zusammen, n = "z" heißt die Eltern entscheiden spontan, wo das Kind schläft.
     n = "offen" lässt einen Tag bewusst frei: Weder Tag noch Nacht sind vergeben, auch nicht nach dem Wochenrhythmus.
     Der gültige Plan wird nie gesondert gespeichert, sondern immer aus allen Vorschlägen in ihrer Reihenfolge berechnet. */
  function plan(cfg, props, closures) {
    const rh = [], ov = {}, liste = ferienliste(cfg), einschulung = ((cfg.anlaesse || []).find(x => x.art === 'einschulung') || {}).tag;
    props.forEach((p, i) => {
      if (p.r && p.r.pat && [14, 28].includes(p.r.pat.length)) rh.push({ from: p.r.from, mo: monday(p.r.from), pat: p.r.pat, i });
      for (const s in p.d || {}) ov[s] = { ...ov[s], ...p.d[s] };
    });
    rh.sort((x, y) => x.from < y.from ? -1 : x.from > y.from ? 1 : x.i - y.i);
    const zu = s => (closures || []).find(c => c.from <= s && s <= c.to) || null, wochen = liste.flatMap(abschnitte), imBlock = s => wochen.some(a => a.von <= s && s <= a.bis); // block = gehört zu einer Ferienwoche, auch das Wochenende danach
    const gilt = s => rh.findLast(x => x.from <= s);
    const rhythmus = s => { const r = gilt(s); return r ? r.pat[diff(s, r.mo) % r.pat.length] : ''; }; // Nacht nur nach dem Wochenrhythmus, ohne Ferien und einzelne Tage
    const gang = s => { const r = gilt(s); return r ? schieb(r.pat, diff(r.mo, monday(s))) : ''; }; // der Takt, der an diesem Tag gilt, ab dem Montag davor
    const night = s => ov[s] && ov[s].n || rhythmus(s);
    const cache = {};
    function day(s) {
      if (cache[s]) return cache[s];
      const n = night(s), m = night(add(s, -1)), w = dow(s), ft = feiertag(s), f = liste.find(x => x.from <= s && s <= x.to) || null, z = zu(s), o = ort(s, cfg);
      const c = (ov[s] && ov[s].c) || '';
      let art, grund = '';
      if (w > 4 || ft) art = 'frei';
      else {
        if (z) grund = z.label || 'Schließtag';
        else if (o === '') grund = 'Zwischen Kita und Schule';
        else if (o === 'schule' && f) grund = f.name;
        else if (s === einschulung) grund = 'Einschulung'; // noch kein normaler Schultag
        art = grund || c ? 'betreuung' : 'normal';
      }
      return cache[s] = { s, n, m, art, c: art === 'betreuung' ? c : '', grund, ort: o, ft, ferien: f, block: imBlock(s), offen: n === 'offen' || art === 'betreuung' && !c && !!(n || m) };
    }
    const urlaub = (p, y) => {
      let k = 0;
      for (const s in ov) if (s.slice(0, 4) === String(y)) { const d = day(s); if (d.art === 'betreuung' && (d.c === p || d.c === 'z') && cfg.arbeitstage[p].includes(dow(s))) k++; }
      return k;
    };
    const naechte = (von, bis) => { const r = { a: 0, b: 0 }; for (const s of range(von, bis)) { const n = night(s); if (n in r) r[n]++; } return r; };
    const tage = (von, bis) => { const r = { a: 0, b: 0 }; for (const s of range(von, bis)) { const d = day(s), w = fuer(bei(d.c) ? d.c : d.n); if (w in r) r[w]++; } return r; };
    const start = () => rh.length ? rh[0].from : Object.keys(ov).sort()[0] || ''; // Einzelne Tage davor, zum Beispiel ein Geburtstag, zählen nicht als Beginn
    return { day, night, rhythmus, gang, urlaub, naechte, tage, start, fest: s => !!ov[s] };
  }

  const person = c => c === 'a' || c === 'b' || c === 'z', oma = c => c === 'oa' || c === 'ob', bei = c => person(c) || oma(c); // bei = dort kann das Kind auch schlafen
  const fuer = c => c === 'oa' ? 'a' : c === 'ob' ? 'b' : c; // Für wen zählt ein Tag? Tage bei einer Oma zählen für ihren Elternteil.
  const schultag = d => d.ort === 'schule' && !d.grund && d.art !== 'frei'; // Auch wenn jemand Urlaub hat, geht das Kind an diesen Tagen in die Schule
  // Wem gehört ein Tag? Wer am Tag betreut, sonst bei wem das Kind abends ist. "offen" = noch niemand
  const wer = d => d.art === 'betreuung' ? d.c || (d.offen ? 'offen' : '') : d.n;

  /* Ferien in Abschnitte teilen: Wochen von Montag bis Sonntag, am Ende nur bis zum letzten Ferientag.
     Rund um Weihnachten gelten eigene Grenzen: Die Woche vor dem 24., der 24. bis 26., danach wieder Wochen. */
  function abschnitte(f) {
    const l = [];
    if (f.id.startsWith('weihnachten')) {
      const x = `${f.from.slice(0, 4)}-12-24`; l.push({ von: monday(add(x, -1)), bis: add(x, -1) }, { von: x, bis: add(x, 2) });
      for (let s = add(x, 3); s <= f.to; s = add(monday(s), 7)) l.push({ von: s, bis: add(monday(s), 6) });
      return l;
    }
    for (const s of range(f.from, f.to)) if (dow(s) < 5) { const z = l[l.length - 1]; if (z && monday(z.von) === monday(s)) z.bis = s; else l.push({ von: s, bis: s }); }
    return l.map(z => dow(z.bis) === 4 ? { von: z.von, bis: add(z.bis, 2) } : z);
  }
  /* Einen Abschnitt in einem Wort lesen: a, b, z = bei dieser Person (nachts = auch die Nächte), g, oa, ob = Betreuung am Tag,
     "" = noch offen, w = wie in jeder Woche, ? = die Tage sind verschieden. */
  function lies(von, bis, plan) {
    const tage = range(von, bis).map(plan.day), pflege = tage.filter(d => d.art === 'betreuung'), c = new Set(pflege.map(d => d.c));
    if (tage.every(d => d.n === 'offen')) return { wer: '', nachts: false };
    if (!pflege.length) { const n = tage[0].n, ganz = bei(n) && tage.every(d => d.n === n) && tage.some(d => plan.rhythmus(d.s) !== n); return { wer: ganz ? n : 'w', nachts: ganz }; }
    const w = [...c][0], normal = tage.some(d => d.art === 'normal'); // Schultage gehören nur dazu, wenn das Kind die ganze Zeit bei derselben Person ist.
    if (c.size > 1 || normal && !(bei(w) && tage.every(d => d.n === w))) return { wer: '?', nachts: false };
    return { wer: w, nachts: bei(w) && pflege.every(d => d.n === w) };
  }
  /* Einen Abschnitt neu vergeben, w wie bei lies(). nurTag = nur die Betreuung am Tag.
     Schultage bleiben Schultage, die Kita darf ausfallen. War der Abschnitt ganz bei einer Person oder bei einer Oma und ist es nicht mehr,
     gilt nachts wieder der Wochenrhythmus, ebenso wenn offene Tage nur am Tag vergeben werden.
     Gemeinsame Nächte (z) ändern sich nur mit ihrem eigenen Abschnitt. */
  function stelle(von, bis, w, plan, nurTag) {
    const alt = lies(von, bis, plan), ganz = bei(w) && !nurTag, warOma = range(von, bis).some(s => oma(plan.night(s))), d = {};
    for (const s of range(von, bis)) {
      const x = plan.day(s), e = d[s] = {};
      if (x.art !== 'frei') {
        if (bei(w) ? x.grund || x.ort === 'kita' : x.grund && w !== 'w') e.c = w;
        else if (x.c && !x.grund) e.c = '';
      }
      if (x.n === 'z' && alt.wer !== 'z') continue;
      if (ganz) e.n = w; else if (alt.nachts || warOma || w && x.n === 'offen') e.n = plan.rhythmus(s);
    }
    return d;
  }
  /* Tage belegen, jeder für sich: w = a, b, z (beide), oa, ob, g = Ganztag, "w" = Kita wie immer, "" = noch offen. Rückgabe: was sich an diesen Tagen ändert.
     In den Ferien geht ein Tag bis zum nächsten Morgen. Außerhalb läuft der Wochenrhythmus weiter: Da geht es an Werktagen nur darum, wer am Tag da ist, sonst um die Nacht.
     ohne = der Plan ohne meine Wünsche: War ein Tag dort schon offen, wird er mit "" wieder genau so. */
  const eltern = c => c === 'a' || c === 'b', werktag = x => x.art !== 'frei' && !(x.art === 'normal' && x.ort === 'schule'), voll = x => x.block && x.grund && werktag(x); // voll = ein Ferientag, an dem es um Tag und Nacht geht
  const bleibt = (x, w, plan) => eltern(x.n) || x.n === 'z' && w === 'z' ? x.n : plan.rhythmus(x.s); // Die Nacht bleibt. War sie offen, spontan oder bei einer Oma, zählt der Wochenrhythmus.
  function belege(tage, w, plan, ohne = plan) {
    const d = {}, offen = s => { const x = ohne.day(s); return x.c ? 'offen' : x.n === ohne.rhythmus(s) ? plan.rhythmus(s) : x.n; };
    for (const s of tage) {
      const x = plan.day(s), e = d[s] = {}, zurueck = bleibt(x, w, plan);
      if (werktag(x)) {
        if (w === 'w' ? x.grund : w === 'g' && !(x.grund && x.ort !== 'kita')) continue; // Kita gibt es nur, wenn sie offen hat, Ganztag nur in den Schulferien
        e.c = w === 'w' ? '' : w;
        if (voll(x)) e.n = w === '' ? offen(s) : w === 'z' ? tage.includes(add(s, 1)) ? 'z' : zurueck : w === 'g' ? zurueck : w; else if (x.n !== zurueck) e.n = zurueck;
      } else if (bei(w)) e.n = w; else if (w === '') e.n = x.block ? 'offen' : plan.rhythmus(s);
    }
    return abends(tage.flatMap(x => [add(x, -1), x]), plan, d);
  }
  /* Der letzte Abend bei einer Oma: Ist am nächsten Ferientag ein Elternteil dran, holt er das Kind dann schon ab. Ist sie selbst oder die andere Oma dran, bleibt es über Nacht.
     Sonst, also vor gemeinsamen Tagen, vor dem Ganztag und am Ende der Ferien, schläft es wie immer. d = was sich schon ändert, es kommt dazu. */
  function abends(tage, plan, d = {}) {
    const dran = s => { const x = plan.day(s), e = d[s]; return (!e ? wer(x) : werktag(x) ? e.c ?? x.c : e.n ?? x.n) || 'offen'; };
    for (const s of new Set(tage)) {
      const x = plan.day(s), c = dran(s), f = plan.day(add(s, 1)), m = f.block ? dran(f.s) : ''; if (!oma(c) || !voll(x)) continue;
      const n = eltern(m) ? m : oma(m) ? c : m === 'offen' ? d[s] ? c : x.n : bleibt(x, '', plan); if (d[s] || n !== x.n) d[s] = { ...d[s], n };
    }
    return d;
  }
  /* Lücken in den Ferien zwischen von und bis füllen. bau(d) = der Plan mit den zusätzlichen Tagen d. Es gelten die Regeln des Grundplans:
     Sommer: erst Ganztag, dann ganze Wochen bei den Eltern, die Mehrheit wechselt jedes Jahr. Herbst und Ostern: eine Woche Eltern, eine Woche Ganztag.
     Weihnachten: die Woche davor im Wechsel, 24. bis 26. zusammen, danach bewusst offen, im Januar wie davor.
     Was schon vergeben oder bewusst offen ist, bleibt. Reicht der Urlaub nicht, übernimmt die andere Person, sonst der Ganztag. */
  function vorschlag(bau, cfg, von, bis) {
    const d = {}, dazu = (x, y) => { const z = { ...x }; for (const s in y) z[s] = { ...z[s], ...y[s] }; return z; };
    for (const f of ferienliste(cfg)) {
      if (f.to < von || f.from > bis) continue;
      const art = f.id.split('-')[0], gerade = +f.from.slice(0, 4) % 2 === 0, l = abschnitte(f), voll = l.filter(a => diff(a.bis, a.von) === 6), g = Math.floor(voll.length / 2), rest = voll.length - g, fuerA = gerade ? Math.ceil(rest / 2) : Math.floor(rest / 2);
      const wem = (a, i) => { const k = voll.indexOf(a);
        if (art === 'weihnachten') return i === 1 ? 'z' : i === 2 ? 'offen' : gerade ? 'a' : 'b';
        if (art === 'sommer') return k < 0 ? 'a' : k < g ? 'g' : k < g + fuerA ? 'a' : 'b';
        if (art === 'ostern' && gerade) return i === l.length - 1 ? 'b' : 'g';
        return i ? 'g' : 'a'; };
      l.forEach((a, i) => {
        if (a.bis < von || a.von > bis) return;
        const p = bau(d), tage = range(a.von, a.bis).map(p.day), luecken = tage.filter(x => x.offen);
        if (!tage.every(x => x.n) || tage.some(x => x.n === 'offen')) return;
        if (tage.some(x => p.fest(x.s))) { for (const x of luecken) if (x.ort === 'schule' && art !== 'weihnachten') d[x.s] = { ...d[x.s], c: 'g' }; return; }
        if (!luecken.length && art !== 'weihnachten') return;
        const w = wem(a, i), kurz = tage.length < 3 && art === 'pfingsten';
        if (w === 'offen') { for (const x of tage) d[x.s] = { n: 'offen' }; return; }
        const erst = kurz && person(tage[0].m) && tage[0].m !== 'z' ? tage[0].m : w, wahl = erst === 'a' || erst === 'b' ? [erst, erst === 'a' ? 'b' : 'a', ...(art === 'weihnachten' ? [] : ['g'])] : [erst];
        for (const x of wahl) {
          const neu = dazu(d, stelle(a.von, a.bis, x, p, kurz)), q = bau(neu);
          if ((x === 'a' || x === 'b') && [a.von, a.bis].some(s => q.urlaub(x, s.slice(0, 4)) > cfg.urlaub[x])) continue;
          Object.assign(d, neu); return;
        }
      });
    }
    return unterschied(d, bau({}));
  }
  // Nur behalten, was wirklich anders ist als im Plan darunter.
  function unterschied(d, plan) {
    const out = {};
    for (const s in d) {
      const x = plan.day(s), frei = x.art === 'frei', { n, c } = d[s];
      const dn = n !== undefined && n !== x.n, dc = c !== undefined && !frei && c !== x.c;
      if (dn || dc) out[s] = c && c === n && !frei ? { n, c } : { ...(dn ? { n } : {}), ...(dc ? { c } : {}) };
    }
    return out;
  }
  /* Änderungen so bündeln, wie jemand sie gemacht hat: Eine Woche ist eine Zeile, gleiche Nachbarwochen wachsen zusammen.
     vorher, nachher = Pläne ohne und mit den Änderungen. alt, neu = wem die Tage gehören, in ihrer Reihenfolge.
     Ändert sich an einem Tag bei einer Oma nur, wo das Kind danach schläft, ist das eine eigene Zeile (nurNacht). Holt es jemand ab, dem der nächste geänderte Tag gehört, zählt der Abend zu dem (ab). */
  function gruppen(d, vorher, nachher) {
    const reihe = l => l.filter((x, i) => x && x !== l[i - 1]), l = [], wem = s => wer(nachher.day(s));
    let ab = '';
    for (const s of Object.keys(d).sort()) {
      const x = nachher.day(s), morgen = add(s, 1); if (oma(x.c) && x.c === vorher.day(s).c) { if (d[morgen] && wem(morgen) === x.n) ab = s; else l.push({ von: s, bis: s, nurNacht: true }); continue; }
      const z = l[l.length - 1], luecke = z && monday(z.bis) === monday(s) && !(wem(z.bis) !== wem(s) && (oma(wem(z.bis)) || oma(wem(s)))) ? range(add(z.bis, 1), add(s, -1)) : null; // Oma und Wochenende sind zwei Zeilen
      if (luecke && luecke.every(x => wem(x) === wem(s) && wem(x) === wem(z.bis))) z.bis = s; else l.push({ von: s, bis: s, ...(ab && add(ab, 1) === s ? { ab } : {}) });
    }
    for (const z of l) {
      if (z.nurNacht) { Object.assign(z, { alt: [vorher.night(z.von)], neu: [nachher.night(z.von)] }); continue; }
      const tage = range(z.von, z.bis), amTag = tage.some(s => d[s] && d[s].c !== undefined);
      const wessen = (plan, alle) => { const x = tage.map(plan.day), pflege = amTag ? x.filter(y => y.art === 'betreuung') : []; return reihe(alle ? x.map(wer) : pflege.length ? pflege.map(wer) : x.map(y => y.n)); };
      // gleich = Am Tag war und ist nichts vergeben. Dann zählt die ganze Woche mit ihrem Wochenende.
      const gleich = String(wessen(nachher)) === 'offen' && (!amTag || String(wessen(vorher)) === 'offen'), neu = wessen(nachher, gleich), pflege = amTag ? tage.map(nachher.day).filter(x => x.art === 'betreuung' && bei(x.c)) : [], nurTag = pflege.some(x => person(x.c) && x.c !== x.n) || pflege.some(x => oma(x.c)) && !pflege.some(x => oma(x.c) && x.c === x.n);
      if (amTag && !nurTag && neu.length === 1 && bei(neu[0])) for (const k of [-1, 1]) // Tage am Rand der Woche, die ohnehin schon so sind, gehören dazu.
        for (let e = k < 0 ? 'von' : 'bis', x; (x = add(z[e], k)) && monday(x) === monday(z.von) && wem(x) === neu[0]; ) z[e] = x;
      Object.assign(z, { alt: wessen(vorher, gleich), neu, amTag, ohneKita: pflege.some(x => !x.grund), nurTag });
    }
    return l.reduce((o, z) => {
      const v = o[o.length - 1];
      if (v && add(v.bis, 1) === z.von && String(v.neu) === String(z.neu) && ['amTag', 'ohneKita', 'nurTag', 'nurNacht'].every(k => v[k] === z[k])) { v.bis = z.bis; v.alt = reihe([...v.alt, ...z.alt]); } else o.push(z);
      return o;
    }, []);
  }

  /* ---------- Besondere Tage ---------- */
  /* Geburtstage und die Einschulung aus den festen Angaben: cfg.anlaesse = [{name, art: geburtstag oder einschulung, tag, jahr, hinweis}].
     tag = "05-12" gilt jedes Jahr, "2027-09-02" einmal. jahr = Geburtsjahr, daraus wird alter. */
  function anlaesse(cfg, von, bis) {
    const l = [];
    for (const x of cfg.anlaesse || []) for (let y = +von.slice(0, 4); y <= +bis.slice(0, 4); y++) {
      const s = x.tag.length > 5 ? x.tag : `${y}-${x.tag}`; if (s.slice(0, 4) === String(y) && von <= s && s <= bis) l.push({ ...x, s, ...(x.jahr ? { alter: y - x.jahr } : {}) });
    }
    return l.sort((x, y) => x.s < y.s ? -1 : 1);
  }
  // Werktage außerhalb der Ferien, an denen das Kind weder in die Kita noch in die Schule geht: Feiertage, Schließtage, einzelne Urlaubstage
  const freieTage = (plan, von, bis) => range(von, bis).filter(s => dow(s) < 5).map(plan.day).filter(d => !d.ferien && d.art !== 'normal' && !schultag(d)).map(d => ({ s: d.s, name: d.ft || d.grund || 'Urlaub' }));

  /* ---------- Der Alltag einer Person: Kind und Arbeit ---------- */
  const min = t => { const [h, m] = t.split(':'); return h * 60 + +m; }, stunden = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; // "8:30" und 510
  const ruhe = n => n > 540 ? 45 : n > 360 ? 30 : 0; // Pause, die mindestens vorgeschrieben ist: nach sechs Stunden 30 Minuten, nach neun 45
  /* Ein Tag aus Sicht einer Person: Wann bringt sie das Kind, wann arbeitet sie, wann holt sie es ab?
     arbeit = {pause, wege: {kita: [von zu Hause, von der Arbeit], schule: …} in Minuten, buero: {keiner, abholen, bringen, beides} je nach Wegen des Tages: ["9:00", "17:00"]}.
     Mit einer Ziffer dahinter gilt eine Zeit nur an diesem Wochentag (bringen4 = freitags), eine Ziffer allein gilt an diesem Wochentag immer (4 = freitags), null heißt frei.
     puffer = Minuten zwischen der Ankunft und dem Moment, in dem niemand mehr auf das Kind aufpasst. spaet = dann muss die Person allerspätestens losfahren. */
  function dienst(d, wer, arbeit, cfg) {
    const wach = d.m === wer, schlaf = d.n === wer, art = d.n === 'z' || d.c === 'z' ? 'zusammen' : d.offen ? 'offen' : d.art === 'frei' ? 'frei' : d.c === wer ? 'urlaub' : 'buero';
    const { pause, wege = {}, buero = {} } = arbeit || {}, ort = schultag(d) ? 'schule' : art !== 'buero' ? '' : d.c === 'g' ? 'schule' : d.c || d.ort, haus = ort === 'schule' ? 'schule' : 'kita', zu = ort === haus ? cfg.oeffnung[haus][1] : '';
    const [an, ab] = cfg.zeiten[haus].map(min), [hin, her] = wege[haus] || [10, 25], bringt = wach && ort ? { los: stunden(an - hin), da: stunden(an) } : null;
    if (art !== 'buero') return { art, ort, wach, schlaf, bringt, holt: null, buero: null, minuten: 0 };
    const lage = wach && schlaf ? 'beides' : wach ? 'bringen' : schlaf ? 'abholen' : 'keiner', t = [lage + dow(d.s), dow(d.s), lage].find(k => k in buero), b = buero[t] ? buero[t].map(x => stunden(min(x))) : null;
    const da = Math.max(ab, b ? min(b[1]) + her : 0), weg = b ? her : hin, dauer = b ? min(b[1]) - min(b[0]) : 0; // Ohne Arbeit an diesem Tag geht es von zu Hause los
    return { art, ort, wach, schlaf, bringt,
      holt: schlaf ? { los: stunden(da - weg), da: stunden(da), zu, puffer: zu ? min(zu) - da : null, spaet: zu ? stunden(min(zu) - weg) : '' } : null,
      buero: b, minuten: dauer - (b ? pause ?? ruhe(dauer) : 0) };
  }
  // Die sieben Wochentage eines Rhythmus: Wie oft bringt und holt diese Person das Kind? 0 = nie, 1 = in manchen Wochen, 2 = in jeder Woche
  function wochendienst(pat, wer) {
    const n = pat.length, oft = i => { const k = [...Array(n / 7).keys()].filter(w => pat[(7 * w + i + n) % n] === wer).length; return k === n / 7 ? 2 : k ? 1 : 0; };
    return WT.map((_, i) => ({ bringt: oft(i - 1), holt: oft(i) }));
  }
  /* Welche Arbeitszeit passt zu einem Wochentag x aus wochendienst()? ab = so früh ist man nach dem Bringen bei der Arbeit, bis = so spät reicht es genau zur Abholzeit,
     schluss = geht man noch später, hat das Haus schon zu. orte = Kita, Schule oder beide, dann zählt das strengere Haus. */
  function zeitfenster(x, wege, cfg, orte) {
    const wahl = (l, besser) => l.reduce((a, b) => a && !besser(b.t, a.t) ? a : b, null), weg = o => (wege[o] || [10, 25])[1];
    const ab = x.bringt ? wahl(orte.map(o => ({ o, t: min(cfg.zeiten[o][0]) + weg(o) })), (p, q) => p > q) : null, bis = x.holt ? wahl(orte.map(o => ({ o, t: min(cfg.zeiten[o][1]) - weg(o) })), (p, q) => p < q) : null;
    const zu = x.holt ? wahl(orte.filter(o => cfg.oeffnung[o][1]).map(o => ({ o, t: min(cfg.oeffnung[o][1]) - weg(o) })), (p, q) => p < q) : null;
    return { ab: ab ? stunden(ab.t) : '', bis: bis ? stunden(bis.t) : '', schluss: zu ? stunden(zu.t) : '', abOrt: ab ? ab.o : '', bisOrt: bis ? bis.o : '' };
  }
  /* Die Arbeitszeit als Termine, wie sie Kollegen sehen sollen: da = an diesem Tag da, von bis. weg = früher weg oder den ganzen Tag nicht da.
     Als Feierabend zählt die späteste eigene Zeit. Warum jemand fehlt, steht hier nicht. Feiertage und noch offene Tage kommen nicht vor. */
  function arbeitstermine(plan, wer, arbeit, cfg, von, bis, weg) {
    const zeiten = Object.values(arbeit.buero).filter(Boolean).map(b => b.map(min)), frueh = Math.min(...zeiten.map(b => b[0])), spaet = Math.max(...zeiten.map(b => b[1])), l = [];
    const arbeitstag = s => plan.day(s).art !== 'frei' && cfg.arbeitstage[wer].includes(dow(s));
    for (const s of range(von, bis)) {
      const { art, buero: b } = dienst(plan.day(s), wer, arbeit, cfg), z = l[l.length - 1];
      if (b) {
        l.push({ von: s, bis: s, art: 'da', zeit: b }); if (!weg) continue;
        if (min(b[0]) - frueh >= 60) l.push({ von: s, bis: s, art: 'weg', zeit: [stunden(frueh), b[0]] });
        if (spaet - min(b[1]) >= 60) l.push({ von: s, bis: s, art: 'weg', zeit: [b[1], stunden(spaet)] });
      } else if (weg && art !== 'offen' && arbeitstag(s)) if (z && z.art === 'weg' && !z.zeit && !range(add(z.bis, 1), add(s, -1)).some(arbeitstag)) z.bis = s; else l.push({ von: s, bis: s, art: 'weg' });
    }
    return l;
  }
  // Ortszeit in Deutschland als Weltzeit: "20270327T080000Z". Sommerzeit gilt vom letzten Sonntag im März, 2 Uhr, bis zum letzten Sonntag im Oktober, 3 Uhr.
  function weltzeit(s, t) {
    const sonntag = m => { const x = iso(Date.UTC(+s.slice(0, 4), m, 0)); return add(x, -((dow(x) + 1) % 7)); }, n = min(t), an = sonntag(3), aus = sonntag(10);
    const sommer = (s > an || s === an && n >= 120) && (s < aus || s === aus && n < 180);
    return new Date(ms(s) + (n - (sommer ? 120 : 60)) * 6e4).toISOString().replace(/[-:]|\.\d{3}/g, '');
  }
  /* Termine aus arbeitstermine() als Kalenderdatei (iCalendar), zum Beispiel für Outlook. Die Anwesenheit steht als Hinweis über dem Tag und lässt ihn frei,
     damit Kollegen Termine eintragen können. Abwesend heißt in Outlook OOF. worte = {da, weg, thema} */
  function kalenderdatei(termine, { da, weg, thema }, jetzt) {
    const kurz = s => s.replace(/-/g, ''), stempel = new Date(jetzt).toISOString().replace(/[-:]|\.\d{3}/g, ''), nr = {};
    const teile = termine.flatMap(t => {
      const frei = t.art === 'da', k = `${kurz(t.von)}-${t.art}`; nr[k] = (nr[k] || 0) + 1;
      return ['BEGIN:VEVENT', `UID:${k}${nr[k]}@arbeitszeiten`, `DTSTAMP:${stempel}`, `SEQUENCE:${Math.floor(jetzt / 6e4) - 28e6}`,
        ...(frei || !t.zeit ? [`DTSTART;VALUE=DATE:${kurz(t.von)}`, `DTEND;VALUE=DATE:${kurz(add(t.bis, 1))}`, 'X-MICROSOFT-CDO-ALLDAYEVENT:TRUE'] : [`DTSTART:${weltzeit(t.von, t.zeit[0])}`, `DTEND:${weltzeit(t.von, t.zeit[1])}`]),
        `SUMMARY:${frei ? `${da} ${t.zeit.join(' bis ')} Uhr` : weg}`, `DESCRIPTION:${thema}`, `CATEGORIES:${thema}`, `TRANSP:${frei ? 'TRANSPARENT' : 'OPAQUE'}`, `X-MICROSOFT-CDO-BUSYSTATUS:${frei ? 'FREE' : 'OOF'}`, 'END:VEVENT'];
    });
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Arbeitszeiten//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${thema}`, ...teile, 'END:VCALENDAR', ''].join('\r\n');
  }
  // Arbeitsminuten in jeder Woche eines Rhythmus. Gerechnet wird im Februar 2027, da gibt es weder Ferien noch Feiertage.
  function wochenstunden(pat, wer, arbeit, cfg) {
    const p = plan({ ...cfg, kitaBis: '', schuleAb: '', ferien: [] }, [{ r: { from: '2027-01-04', pat } }], []);
    return [...Array(pat.length / 7).keys()].map(i => add('2027-02-01', 7 * i)).map(mo => range(mo, add(mo, 6)).reduce((n, s) => n + dienst(p.day(s), wer, arbeit, cfg).minuten, 0));
  }
  // Von wann bis wann ist das Kind am Stück bei einer Person oder mit beiden zusammen (n)? Der Aufenthalt, der gerade läuft, sonst der nächste. Am ersten Tag kommt das Kind, am letzten geht es.
  function aufenthalt(plan, wer, ab) {
    const da = s => [wer, 'z'].includes(plan.night(s)), jetzt = da(add(ab, -1)), grenze = [add(ab, -400), add(ab, 800)]; let von = jetzt ? add(ab, -1) : ab, bis;
    while (!da(von)) { von = add(von, 1); if (von > grenze[1]) return null; }
    const n = plan.night(von); while (plan.night(add(von, -1)) === n && von > grenze[0]) von = add(von, -1);
    for (bis = von; plan.night(bis) === n && bis < grenze[1];) bis = add(bis, 1);
    return { von, bis, jetzt, n };
  }
  // Urlaub einer Person am Stück. Wochenenden, Feiertage und freie Wochentage dazwischen trennen nicht, zählen aber nicht mit.
  function urlaube(plan, wer, cfg, von, bis) {
    const l = [], arbeitet = s => plan.day(s).art !== 'frei' && cfg.arbeitstage[wer].includes(dow(s));
    for (const s of range(von, bis)) {
      const { art, c } = plan.day(s), x = l[l.length - 1]; if (art !== 'betreuung' || c !== wer && c !== 'z' || !arbeitet(s)) continue;
      if (x && !range(add(x.bis, 1), add(s, -1)).some(arbeitet)) { x.bis = s; x.tage++; } else l.push({ von: s, bis: s, tage: 1 });
    }
    return l;
  }

  const mitJahr = (a, b) => (a === b ? lang(a) : vonBis(a, b)) + ' ' + b.slice(0, 4);
  // Überschrift eines Vorschlags. gr = seine Änderungen als Gruppen, ganz = Er steht für den ganzen Plan, weil noch nichts abgemacht ist.
  function titel({ r }, gr, ganz) {
    const n = gr.length + (r ? 1 : 0), wie = k => `${k} ${k === 1 ? 'Änderung' : 'Änderungen'}`;
    if (ganz) return n ? `Der ganze Plan mit ${wie(n)}` : 'Der ganze Plan, so wie er ist';
    if (r) { const k = modell(r.pat), neu = `Neuer Takt${k ? ` „${MUSTER[k].kurz}“` : ''}`; return n > 1 ? `${neu} und ${n - 1} weitere ${n === 2 ? 'Änderung' : 'Änderungen'}` : `${neu} ab ${datum(r.from)}`; }
    return n === 1 ? mitJahr(gr[0].von, gr[0].bis) : wie(n);
  }

  const api = { WT, WTL, MON, ms, iso, add, diff, dow, monday, range, today, lang, vonBis, datum, ostern, feiertag, FERIEN, ferienliste, pruefeFerien, config, ort, MUSTER, tausche, schieb, modell, passend, takt, merkmale, nacht, plan, person, oma, bei, fuer, schultag, wer, abschnitte, lies, stelle, belege, abends, vorschlag, anlaesse, freieTage, unterschied, gruppen, min, stunden, ruhe, dienst, wochendienst, zeitfenster, arbeitstermine, weltzeit, kalenderdatei, wochenstunden, aufenthalt, urlaube, mitJahr, titel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Plan = api;
})(typeof self !== 'undefined' ? self : this);
/* Fassung 575cef807c25 */
