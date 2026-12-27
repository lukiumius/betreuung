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

  /* Modelle für die normale Woche. Alle teilen die Zeit zur Hälfte, pat = 14 Nächte ab Montag, dann von vorn.
     Dass kurze Abstände jüngeren Kindern helfen, steht zum Beispiel in der Broschüre „Wechselmodell“ des VAMV Berlin von 2021, Seite 13. */
  const MUSTER = {
    fest: { kurz: '2-2-5-5', name: 'Feste Tage, Wochenende im Wechsel', pat: 'bbaaaaabbaabbb', gut: 'Montag bis Donnerstag ist jede Woche gleich, und jedes Wochenende bleibt am Stück.', denk: 'Wochenende und feste Tage hängen zusammen. Dann dauert es fünf Nächte bis zum Wiedersehen.' },
    rotierend: { kurz: '2-2-3', name: 'Wechsel alle zwei bis drei Tage', pat: 'aabbaaabbaabbb', gut: 'Beide sind oft da. Für jüngere Kinder ist das häufig leichter.', denk: 'Es gibt viele Wechsel, und kein Wochentag ist fest.' },
    geteilt: { kurz: '3-4-4-3', name: 'Drei Tage hier, vier Tage dort', pat: 'bbaaaabbbaaabb', gut: 'Montag bis Freitag ist jede Woche gleich. Nur der Samstag wechselt.', denk: 'Kein Wochenende bleibt am Stück. Dort übergebt ihr direkt, ohne Kita oder Schule dazwischen.' },
    woche: { kurz: '7-7', name: 'Eine Woche hier, eine Woche dort', pat: 'aaaaaaabbbbbbb', gut: 'Nur ein Wechsel in der Woche, immer am Montag. Das bringt Ruhe in den Alltag.', denk: 'Sieben Nächte bis zum Wiedersehen sind für jüngere Kinder lang.' }
  };
  const tausche = pat => [...pat].map(p => p === 'a' ? 'b' : 'a').join(''); // die Personen
  const varianten = pat => [pat, pat.slice(7) + pat.slice(0, 7)].flatMap(x => [x, tausche(x)]); // dazu die Wochen
  const modell = pat => Object.keys(MUSTER).find(k => varianten(MUSTER[k].pat).includes(pat)) || '';
  // Die Fassung eines Modells, bei der sich gegenüber dem Rhythmus jetzt am wenigsten ändert
  const passend = (pat, jetzt) => { const gleich = x => [...x].filter((p, i) => p === jetzt[i]).length; return varianten(pat).reduce((x, y) => gleich(y) > gleich(x) ? y : x); };
  // Wie oft wird in zwei Wochen gewechselt, und wie viele Nächte sind es höchstens am Stück?
  function takt(pat) {
    const l = pat + pat; let n = 0, laengste = 0;
    for (let i = 0; i < 28; i++) { n = l[i] === l[i - 1] ? n + 1 : 1; laengste = Math.max(laengste, n); }
    return { wechsel: [...pat].filter((p, i) => p !== l[i + 13]).length, laengste };
  }

  /* Ein Vorschlag trägt entweder r = {from, pat} (Rhythmus, 14 Nächte ab Montag)
     oder d = {"2027-11-02": {n: "a", c: "a"}, …}: n = bei wem das Kind schläft, c = wer tagsüber betreut
     (a, b = Elternteil mit Urlaub, g = Ganztag, oa, ob = Oma). Auch n kann eine Oma sein: Dann ist das Kind ganz dort, und beide Eltern haben frei.
     Der Wert z steht für gemeinsame Tage: c = "z" heißt mit beiden zusammen, n = "z" heißt die Eltern entscheiden spontan, wo das Kind schläft.
     n = "offen" lässt einen Tag bewusst frei: Weder Tag noch Nacht sind vergeben, auch nicht nach dem Wochenrhythmus.
     Der gültige Plan wird nie gesondert gespeichert, sondern immer aus allen Vorschlägen in ihrer Reihenfolge berechnet. */
  function plan(cfg, props, closures) {
    const rh = [], ov = {}, liste = ferienliste(cfg), einschulung = ((cfg.anlaesse || []).find(x => x.art === 'einschulung') || {}).tag;
    props.forEach((p, i) => {
      if (p.r && p.r.pat && p.r.pat.length === 14) rh.push({ from: p.r.from, mo: monday(p.r.from), pat: p.r.pat, i });
      for (const s in p.d || {}) ov[s] = { ...ov[s], ...p.d[s] };
    });
    rh.sort((x, y) => x.from < y.from ? -1 : x.from > y.from ? 1 : x.i - y.i);
    const zu = s => (closures || []).find(c => c.from <= s && s <= c.to) || null;
    function rhythmus(s) { // Nacht nur nach dem Wochenrhythmus, ohne Ferien und einzelne Tage
      let r = null;
      for (const x of rh) if (x.from <= s) r = x;
      return r ? r.pat[diff(s, r.mo) % 14] : '';
    }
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
      return cache[s] = { s, n, m, art, c: art === 'betreuung' ? c : '', grund, ort: o, ft, ferien: f, offen: n === 'offen' || art === 'betreuung' && !c && !!(n || m) };
    }
    const urlaub = (p, y) => {
      let k = 0;
      for (const s in ov) if (s.slice(0, 4) === String(y)) { const d = day(s); if (d.art === 'betreuung' && (d.c === p || d.c === 'z') && cfg.arbeitstage[p].includes(dow(s))) k++; }
      return k;
    };
    const naechte = (von, bis) => { const r = { a: 0, b: 0 }; for (const s of range(von, bis)) { const n = night(s); if (n in r) r[n]++; } return r; };
    const start = () => rh.length ? rh[0].from : Object.keys(ov).sort()[0] || ''; // Einzelne Tage davor, zum Beispiel ein Geburtstag, zählen nicht als Beginn
    return { day, night, rhythmus, urlaub, naechte, start, fest: s => !!ov[s] };
  }

  const person = c => c === 'a' || c === 'b' || c === 'z', oma = c => c === 'oa' || c === 'ob', bei = c => person(c) || oma(c); // bei = dort kann das Kind auch schlafen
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
  // Eine Woche bei der Oma w: Von Montagmorgen bis Freitagabend, auch nachts. Das Wochenende danach übernimmt we. Ohne Angabe ist es der Elternteil, der ohnehin dran ist.
  function omawoche(von, bis, w, plan, we) {
    const d = stelle(von, bis, w, plan);
    for (const s in d) if (dow(s) > 3 && we !== w) d[s].n = we || plan.rhythmus(s);
    return d;
  }
  /* Einen Abschnitt aufteilen: Nur diese Tage neu vergeben, w wie bei lies(). Was zusammenhängt, zählt als ein Stück.
     Tag und Nacht gehören zusammen. Nur wenn an ein, zwei Tagen bisher bloß der Tag vergeben war (Ganztag, Kita, Oma), geht es auch weiter bloß um den Tag.
     Kommt niemand für die Nacht infrage, zum Beispiel beim Ganztag, bleibt sie, wie sie ist. nurTag = Es ist ausdrücklich so oder so gewollt. */
  function teile(tage, w, plan, nurTag) {
    const d = {}, stuecke = [];
    for (const s of [...tage].sort()) { const x = stuecke[stuecke.length - 1]; if (x && add(x[1], 1) === s) x[1] = s; else stuecke.push([s, s]); }
    for (const [von, bis] of stuecke) {
      const l = range(von, bis).map(plan.day), bloss = l.length < 3 && l.every(x => x.art === 'betreuung' ? x.c && x.c !== x.n : x.art === 'normal' && x.ort === 'kita');
      if (bei(w)) Object.assign(d, stelle(von, bis, w, plan, nurTag ?? bloss));
      else for (const x of l) d[x.s] = { ...stelle(x.s, x.s, w, plan)[x.s], n: person(x.n) && x.art !== 'frei' ? x.n : plan.rhythmus(x.s) };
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
     vorher, nachher = Pläne ohne und mit den Änderungen. alt, neu = wem die Tage gehören, in ihrer Reihenfolge. */
  function gruppen(d, vorher, nachher) {
    const reihe = l => l.filter((x, i) => x && x !== l[i - 1]), l = [], wem = s => wer(nachher.day(s));
    for (const s of Object.keys(d).sort()) {
      const z = l[l.length - 1], luecke = z && monday(z.bis) === monday(s) && !(wem(z.bis) !== wem(s) && (oma(wem(z.bis)) || oma(wem(s)))) ? range(add(z.bis, 1), add(s, -1)) : null; // Oma und Wochenende sind zwei Zeilen
      if (luecke && luecke.every(x => wem(x) === wem(s) && wem(x) === wem(z.bis))) z.bis = s; else l.push({ von: s, bis: s });
    }
    for (const z of l) {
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
      if (v && add(v.bis, 1) === z.von && String(v.neu) === String(z.neu) && ['amTag', 'ohneKita', 'nurTag'].every(k => v[k] === z[k])) { v.bis = z.bis; v.alt = reihe([...v.alt, ...z.alt]); } else o.push(z);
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
  /* Ein Tag aus Sicht einer Person: Wann bringt sie das Kind, wann arbeitet sie, wann holt sie es ab?
     arbeit = {pause, wege: {kita: [von zu Hause, vom Büro], schule: …} in Minuten, buero: {keiner, abholen, bringen, beides} je nach Wegen des Tages: ["9:00", "17:00"]}.
     Mit einer Ziffer dahinter gilt eine Bürozeit nur an diesem Wochentag (bringen4 = freitags), null heißt frei.
     puffer = Minuten zwischen der Ankunft und dem Moment, in dem niemand mehr auf das Kind aufpasst. spaet = dann muss die Person allerspätestens losfahren. */
  function dienst(d, wer, arbeit, cfg) {
    const wach = d.m === wer, schlaf = d.n === wer, art = d.n === 'z' || d.c === 'z' ? 'zusammen' : d.offen ? 'offen' : d.art === 'frei' ? 'frei' : d.c === wer ? 'urlaub' : 'buero';
    const { pause = 0, wege = {}, buero = {} } = arbeit || {}, ort = schultag(d) ? 'schule' : art !== 'buero' ? '' : d.c === 'g' ? 'schule' : d.c || d.ort, haus = ort === 'schule' ? 'schule' : 'kita', zu = ort === haus ? cfg.oeffnung[haus][1] : '';
    const [an, ab] = cfg.zeiten[haus].map(min), [hin, her] = wege[haus] || [10, 25], bringt = wach && ort ? { los: stunden(an - hin), da: stunden(an) } : null;
    if (art !== 'buero') return { art, ort, wach, schlaf, bringt, holt: null, buero: null, minuten: 0 };
    const lage = wach && schlaf ? 'beides' : wach ? 'bringen' : schlaf ? 'abholen' : 'keiner', eigen = lage + dow(d.s), b = (eigen in buero ? buero[eigen] : buero[lage]) || null;
    const da = Math.max(ab, b ? min(b[1]) + her : 0);
    return { art, ort, wach, schlaf, bringt,
      holt: schlaf ? { los: stunden(da - her), da: stunden(da), zu, puffer: zu ? min(zu) - da : null, spaet: zu ? stunden(min(zu) - her) : '' } : null,
      buero: b, minuten: b ? min(b[1]) - min(b[0]) - pause : 0 };
  }
  // Bürominuten der zwei Wochen eines Rhythmus. Gerechnet wird im Februar 2027, da gibt es weder Ferien noch Feiertage.
  function wochenstunden(pat, wer, arbeit, cfg) {
    const p = plan({ ...cfg, kitaBis: '', schuleAb: '', ferien: [] }, [{ r: { from: '2027-01-04', pat } }], []);
    return ['2027-02-01', '2027-02-08'].map(mo => range(mo, add(mo, 6)).reduce((n, s) => n + dienst(p.day(s), wer, arbeit, cfg).minuten, 0));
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
    if (r) return n > 1 ? `Neuer Wochenrhythmus und ${n - 1} weitere ${n === 2 ? 'Änderung' : 'Änderungen'}` : `Neuer Wochenrhythmus ab ${datum(r.from)}`;
    return n === 1 ? mitJahr(gr[0].von, gr[0].bis) : wie(n);
  }

  const api = { WT, WTL, MON, ms, iso, add, diff, dow, monday, range, today, lang, vonBis, datum, ostern, feiertag, FERIEN, ferienliste, pruefeFerien, config, ort, MUSTER, tausche, modell, passend, takt, plan, person, oma, bei, schultag, wer, abschnitte, lies, stelle, omawoche, teile, vorschlag, anlaesse, freieTage, unterschied, gruppen, min, stunden, dienst, wochenstunden, aufenthalt, urlaube, mitJahr, titel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Plan = api;
})(typeof self !== 'undefined' ? self : this);
/* Fassung 65720492d19a */
