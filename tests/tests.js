// Aufruf: siehe tests/lauf-jsc.js
import * as K from '../js/kern.js';
import { Suche, DIREKT, schluessel } from '../js/suche.js';
import { achse } from '../js/diagramm.js';

export function lauf(B) {
  const aus = [];
  const test = (n, f) => { try { f(); aus.push([true, n]); } catch (e) { aus.push([false, `${n}: ${e.message}`]); } };
  const gleich = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
  const nah = (a, b) => { if (!(Math.abs(a - b) < 1e-6)) throw new Error(`${a} statt ${b}`); };
  const wirft = (f, teil) => { try { f(); } catch (e) { if (!(e instanceof K.Fehler)) throw new Error('falsche Fehlerart: ' + e); if (!e.message.includes(teil)) throw new Error(`Meldung war „${e.message}“`); return; } throw new Error('kein Fehler'); };

  const jetzt = new Date('2026-12-25T20:00:00Z');
  const gut = () => ({ format: 'kalorienfoto-v1', zeit: '2026-12-25T12:30:00.123Z', gericht: 'Reis mit Huhn', teile: [{ name: 'Reis', gramm: 200, kcal: 260 }, { name: 'Huhn', gramm: 120, kcal: 198 }] });
  const pruef = o => K.importPruefen(typeof o === 'string' ? o : JSON.stringify(o), jetzt);
  const mit = f => { const o = gut(); f(o); return o; };

  test('Import: gültig', () => { const r = pruef(gut()); gleich(r.gericht, 'Reis mit Huhn'); gleich(r.teile.length, 2); });
  test('Import: Leerraum am Rand ist egal', () => gleich(pruef('\n ' + JSON.stringify(gut()) + ' \n').schluessel, pruef(gut()).schluessel));
  test('Import: gleiche Zeit in anderer Zeitzone = gleicher Schlüssel', () => gleich(pruef(mit(o => { o.zeit = '2026-12-25T13:30:00.123+01:00'; })).schluessel, pruef(gut()).schluessel));
  test('Import: andere Zeit = anderer Schlüssel', () => { if (pruef(mit(o => { o.zeit = '2026-12-25T12:30:01Z'; })).schluessel === pruef(gut()).schluessel) throw new Error('gleich'); });
  test('Import: unsichtbare Zeichen und HTML bleiben harmloser Text', () => gleich(pruef(mit(o => { o.gericht = 'A\u202e\n<b>B</b>'; })).gericht, 'A <b>B</b>'));
  const falsch = [
    ['leer', '', 'leer'], ['Prosa', 'hallo', 'kein Ergebnis'], ['abgeschnitten', JSON.stringify(gut()).slice(0, -5), 'unvollständig'], ['Liste', '[]', 'kein Ergebnis'], ['null', 'null', 'kein Ergebnis'],
    ['Format', mit(o => { o.format = 'v2'; }), 'Falsches Format'], ['Feld fehlt', mit(o => { delete o.gericht; }), 'gericht'], ['Feld zu viel', mit(o => { o.x = 1; }), 'Unbekanntes Feld'],
    ['Teil: Feld zu viel', mit(o => { o.teile[1].foto = 'x'; }), 'Bestandteil 2'], ['Teil ist null', mit(o => { o.teile[0] = null; }), 'Bestandteil 1'], ['keine Teile', mit(o => { o.teile = []; }), 'keine Bestandteile'], ['Teile kein Array', mit(o => { o.teile = {}; }), 'Liste'],
    ['zu viele Teile', mit(o => { o.teile = Array(51).fill(o.teile[0]); }), 'Zu viele'], ['Gramm als Text', mit(o => { o.teile[0].gramm = '200'; }), 'Zahl'], ['Gramm null', mit(o => { o.teile[0].gramm = null; }), 'Zahl'],
    ['negativ', mit(o => { o.teile[0].kcal = -1; }), 'negativ'], ['zu hoch', mit(o => { o.teile[0].gramm = 5001; }), 'unplausibel'], ['1e999', JSON.stringify(gut()).replace('200', '1e999'), 'Zahl'],
    ['Name leer', mit(o => { o.teile[0].name = '  '; }), 'leer'], ['Zeit ohne Zone', mit(o => { o.zeit = '2026-12-25T12:30:00'; }), 'ISO'], ['31. Februar', mit(o => { o.zeit = '2026-02-31T12:30:00Z'; }), 'ISO'], ['25 Uhr', mit(o => { o.zeit = '2026-02-01T25:30:00Z'; }), 'ISO'],
    ['Zukunft', mit(o => { o.zeit = '2027-01-01T12:30:00Z'; }), 'Zukunft'], ['riesig', ' '.repeat(10) + 'x'.repeat(60000), 'zu lang'],
  ];
  for (const [n, o, m] of falsch) test('Import abgelehnt: ' + n, () => wirft(() => pruef(o), m));

  test('Datum: Woche beginnt Montag, auch über Jahreswechsel und Zeitumstellung', () => {
    gleich(K.montagVon('2027-01-03'), '2026-12-28'); gleich(K.montagVon('2026-12-28'), '2026-12-28'); gleich(K.tagPlus('2026-03-28', 2), '2026-03-30'); gleich(K.tagPlus('2026-10-24', 2), '2026-10-26');
  });
  test('Datum: Prüfung', () => { gleich([K.istTag('2028-02-29'), K.istTag('2027-02-29'), K.istTag(''), K.istTag('abc')], [true, false, false, false]); });
  test('Foto-Adresse: nur Claude-Artefakte', () => {
    gleich(K.fotoAdressePruefen(' https://claude.ai/artifact/Abc123?x=1#y '), 'https://claude.ai/artifact/Abc123');
    for (const u of ['', 'claude.ai/artifact/a', 'http://claude.ai/artifact/a', 'https://claude.ai.boese.de/artifact/a', 'https://claude.ai@boese.de/artifact/a', 'javascript:alert(1)', 'https://claude.ai/', 'https://claude.ai:444/artifact/a']) wirft(() => K.fotoAdressePruefen(u), 'https://claude.ai/');
  });
  test('Zahl lesen', () => { gleich([K.zahlLesen('1,5'), K.zahlLesen('1.5'), K.zahlLesen('')], [1.5, 1.5, null]); if (![K.zahlLesen('-1'), K.zahlLesen('1e3'), K.zahlLesen('12 g')].every(Number.isNaN)) throw new Error('nicht NaN'); });

  const L = new Map(B.lebensmittel.map(z => { const o = K.blsObjekt(B.spalten, z); return [o.code, o]; }));
  const f = c => L.get(c) || null, code = n => [...L.values()].find(x => x.name === n).code;
  const butter = { name: 'Butter', gramm: 10, kcalRef: 75, grammRef: 10, bls: code('Süßrahmbutter') };
  const oel = { name: 'Öl', gramm: 10, kcalRef: 88, grammRef: 10, bls: code('Olivenöl') };
  const ohne = { name: 'X', gramm: 50, kcalRef: 100, grammRef: 100, bls: null };
  test('Nährwerte: Gramm mal BLS', () => { nah(K.summe([butter], f, 'kcal').w, 74.7); nah(K.summe([butter], f, 'fs_kurz').w, 0.3406); gleich(K.summe([butter], f, 'fett').vollstaendig, true); });
  test('Ohne Zuordnung: kcal anteilig, Rest unbekannt', () => { nah(K.summe([ohne], f, 'kcal').w, 50); gleich(K.summe([ohne], f, 'fett').w, null); gleich(K.summe([ohne], f, 'fett').offen, 1); });
  test('Mischung ist als unvollständig markiert', () => { const s = K.summe([butter, ohne], f, 'fett'); nah(s.w, 8.25); gleich(s.vollstaendig, false); gleich(K.summe([butter, ohne], f, 'kcal').vollstaendig, true); });
  test('Fehlender BLS-Wert bleibt unbekannt, nicht 0', () => gleich(K.summe([oel], f, 'fs_kurz').w, null));
  test('Teilweise bekannte Kettenlänge ist nur Mindestwert', () => { const s = K.summe([oel], f, 'fs_lang'); nah(s.w, 9.41); gleich(s.vollstaendig, false); });
  test('Ohne Gramm-Bezug bleibt kcal unverändert', () => nah(K.kcalEigen({ kcalRef: 80, grammRef: 0, gramm: 30 }), 80));
  test('0 g mit geschätzten kcal: kcal zählen, Rest unbekannt', () => { const t = { ...butter, gramm: 0, grammRef: 0, kcalRef: 120 }; gleich(K.summe([t], f, 'kcal').w, 120); gleich(K.summe([t], f, 'fett').w, null); gleich(K.abweichung(t, f(t.bls)), null); });
  test('Vom Nutzer auf 0 g gesetzt zählt 0', () => gleich(K.summe([{ ...butter, gramm: 0 }], f, 'kcal').w, 0));
  test('Abweichung wird erkannt', () => { gleich(K.abweichung({ ...butter, gramm: 100, grammRef: 100, kcalRef: 200 }, f(butter.bls)) !== null, true); gleich(K.abweichung(butter, f(butter.bls)), null); });
  test('Woche: Schnitt nur über Tage mit Einträgen', () => {
    const w = K.woche([{ datum: '2026-12-21', teile: [butter] }, { datum: '2026-12-23', teile: [butter, butter] }, { datum: '2026-12-28', teile: [butter] }], '2026-12-21', f, 'kcal');
    nah(w.gesamt, 224.1); nah(w.schnitt, 112.05); gleich(w.anzahl, 2); gleich(w.vollstaendig, true); gleich(w.tage[1].w, null);
  });
  test('Woche: unvollständiger Tag zieht durch', () => gleich(K.woche([{ datum: '2026-12-21', teile: [butter, ohne] }], '2026-12-21', f, 'fett').vollstaendig, false));

  const e = { id: 'a-1', datum: '2026-12-25', mahlzeit: 'Snack', gericht: 'Brot', erstellt: 1, importKey: 'k', teile: [{ ...butter, geprueft: true }] };
  const sich = x => JSON.stringify({ format: K.SICHERUNG, erstellt: '', eintraege: x, zuordnungen: [{ name: 'butter', bls: butter.bls }, { name: 'x', bls: null }] });
  test('Sicherung: hin und zurück gleich', () => { const r = K.sicherungPruefen(sich([K.eintragPruefen(e, f)]), c => L.has(c)); gleich(r.eintraege, [K.eintragPruefen(e, f)]); gleich(r.zuordnungen.length, 2); });
  test('Sicherung: beschädigt wird abgelehnt', () => {
    wirft(() => K.sicherungPruefen('{', f), 'kein JSON'); wirft(() => K.sicherungPruefen('{}', f), 'keine Sicherung'); wirft(() => K.sicherungPruefen(sich([{ ...e, datum: 'x' }]), f), 'Eintrag 1');
    wirft(() => K.sicherungPruefen(sich([e, e]), f), 'doppelte'); wirft(() => K.sicherungPruefen(sich([{ ...e, teile: [{ name: 'a', gramm: 'x' }] }]), f), 'Zahl');
  });

  const S = new Suche([...L.values()]);
  test('Alle fest hinterlegten Namen gibt es im BLS und sie gewinnen', () => {
    const namen = new Set([...L.values()].map(x => x.name));
    for (const [k, v] of Object.entries(DIREKT)) { if (!namen.has(v)) throw new Error('fehlt: ' + v); if (schluessel(k) !== k) throw new Error('Schreibweise: ' + k); if (S.vorschlag(k)?.name !== v) throw new Error(`${k} -> ${S.vorschlag(k)?.name}`); }
  });
  const paare = [['Reis, gekocht', 130, 'Reis gekocht'], ['Nudeln', 150, 'Teigwaren eifrei, gekocht'], ['Brokkoli', 35, 'Broccoli'], ['Erdäpfelpüree', 90, 'Kartoffelpüree mit Milch'], ['Hähnchenbrust gebraten', 165, 'Hähnchen Brustfilet, gebraten'], ['Olivenöl', 884, 'Olivenöl'], ['Ei', 150, 'Hühnerei gekocht'], ['Banane', 90, 'Banane roh'], ['Haferflocken', 370, 'Hafer Flocken'], ['Lachsfilet', 200, 'Lachs ']];
  for (const [n, k, w] of paare) test(`Vorschlag ${n}`, () => { const v = S.vorschlag(n, k)?.name || 'nichts'; if (!v.startsWith(w)) throw new Error(v); });
  test('Unbekanntes bekommt keinen Vorschlag', () => { for (const n of ['Xyzabc', '', '???', '12']) gleich(S.vorschlag(n, 100), null); });
  test('Achse: runde Schritte', () => { for (const m of [0.03, 1, 7, 99, 2140, 4000]) { const a = achse(m); if (a.oben < m || a.oben / a.schritt > 4.01) throw new Error(m + ' ' + JSON.stringify(a)); } });
  return aus;
}
