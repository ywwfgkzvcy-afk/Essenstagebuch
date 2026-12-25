// Reine Logik ohne Oberfläche und ohne Speicher. Getestet in tests/tests.js.

export const NAEHRWERTE = [
  { id: 'kcal', name: 'Energie', einheit: 'kcal', ebene: 0 },
  { id: 'eiweiss', name: 'Eiweiß', einheit: 'g', ebene: 0 },
  { id: 'fett', name: 'Fett', einheit: 'g', ebene: 0 },
  { id: 'fs_ges', name: 'gesättigt', lang: 'Fettsäuren gesättigt', einheit: 'g', ebene: 1 },
  { id: 'fs_einf', name: 'einfach ungesättigt', lang: 'Fettsäuren einfach ungesättigt', einheit: 'g', ebene: 1 },
  { id: 'fs_mehrf', name: 'mehrfach ungesättigt', lang: 'Fettsäuren mehrfach ungesättigt', einheit: 'g', ebene: 1 },
  { id: 'omega3', name: 'Omega-3', einheit: 'g', ebene: 2 },
  { id: 'omega6', name: 'Omega-6', einheit: 'g', ebene: 2 },
  { id: 'fs_kurz', name: 'kurzkettig (C4)', lang: 'Fettsäuren kurzkettig (C4)', einheit: 'g', ebene: 1, gruppe: 'Fettsäuren nach Kettenlänge' },
  { id: 'fs_mittel', name: 'mittelkettig (C6–C12)', lang: 'Fettsäuren mittelkettig (C6–C12)', einheit: 'g', ebene: 1 },
  { id: 'fs_lang', name: 'langkettig (ab C14)', lang: 'Fettsäuren langkettig (ab C14)', einheit: 'g', ebene: 1 },
  { id: 'kh', name: 'Kohlenhydrate', einheit: 'g', ebene: 0 },
  { id: 'zucker', name: 'Zucker (kurzkettig)', einheit: 'g', ebene: 1 },
  { id: 'oligo', name: 'Oligosaccharide', einheit: 'g', ebene: 1 },
  { id: 'staerke', name: 'Stärke (langkettig)', einheit: 'g', ebene: 1 },
  { id: 'ballast', name: 'Ballaststoffe', einheit: 'g', ebene: 0 },
];
export const MAHLZEITEN = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snack'];
const MINDEST_BIT = { fs_kurz: 1, fs_mittel: 2, fs_lang: 4 };

export class Fehler extends Error {}

// ---------- Datum ----------
const zwei = n => String(n).padStart(2, '0');
export const tagVon = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const alsDatum = tag => { const [j, m, t] = tag.split('-').map(Number); return new Date(j, m - 1, t, 12); };
export const tagPlus = (tag, n) => { const d = alsDatum(tag); d.setDate(d.getDate() + n); return tagVon(d); };
export const montagVon = tag => tagPlus(tag, -((alsDatum(tag).getDay() + 6) % 7));
export const istTag = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '2000-01-01' && tagVon(alsDatum(s)) === s;
export function mahlzeitFuer(d) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 4 && h < 10.5) return 'Frühstück';
  if (h >= 11 && h < 14.5) return 'Mittagessen';
  if (h >= 17 && h < 22) return 'Abendessen';
  return 'Snack';
}

// ---------- Nährwerte ----------
/** Zeile aus bls.json -> Objekt mit Nährwerten je 100 g. */
export function blsObjekt(spalten, zeile) {
  const o = {};
  spalten.forEach((s, i) => { o[s] = zeile[i]; });
  return o;
}

/** kcal aus Foto oder Handeingabe, auf die aktuelle Grammzahl umgerechnet. */
export function kcalEigen(teil) {
  if (teil.kcalRef == null) return null;
  return teil.grammRef > 0 ? teil.kcalRef * teil.gramm / teil.grammRef : teil.kcalRef;
}

/** kcal bekannt, aber kein Gewicht (Foto liefert 0 g): BLS lässt sich dann nicht anwenden. */
export const ohneGewicht = teil => teil.gramm === 0 && teil.kcalRef > 0 && !(teil.grammRef > 0);

/** Ein Wert eines Teils: {w: Zahl|null, min: true wenn nur Mindestwert}. */
export function teilWert(teil, lm, id) {
  if (lm && !ohneGewicht(teil)) {
    const v = lm[id];
    if (v == null) return { w: null, min: false };
    return { w: v * teil.gramm / 100, min: !!(lm.mindest & (MINDEST_BIT[id] || 0)) };
  }
  return { w: id === 'kcal' ? kcalEigen(teil) : null, min: false };
}

/** Summe über Teile. offen = Teile ohne Angabe. w ist null, wenn nichts bekannt ist. */
export function summe(teile, finde, id) {
  let w = null, offen = 0, min = false;
  for (const t of teile) {
    const v = teilWert(t, t.bls ? finde(t.bls) : null, id);
    if (v.w == null) offen++; else { w = (w || 0) + v.w; min = min || v.min; }
  }
  return { w, offen, vollstaendig: offen === 0 && !min, teile: teile.length };
}

/** Wochenwerte: 7 Tage ab Montag. Der Schnitt zählt nur Tage mit bekanntem Wert. */
export function woche(eintraege, montag, finde, id) {
  const tage = Array.from({ length: 7 }, (_, i) => {
    const tag = tagPlus(montag, i);
    return { tag, ...summe(eintraege.filter(e => e.datum === tag).flatMap(e => e.teile), finde, id) };
  });
  const mit = tage.filter(t => t.w != null);
  const gesamt = mit.length ? mit.reduce((a, t) => a + t.w, 0) : null;
  return {
    tage, gesamt, schnitt: mit.length ? gesamt / mit.length : null, anzahl: mit.length,
    vollstaendig: tage.every(t => t.vollstaendig),
  };
}

/** Große Abweichung zwischen Foto-kcal und BLS-kcal? */
export function abweichung(teil, lm) {
  const a = kcalEigen(teil);
  if (!lm || a == null || lm.kcal == null || ohneGewicht(teil)) return null;
  const b = lm.kcal * teil.gramm / 100;
  const d = Math.abs(a - b);
  return d > 40 && d > 0.3 * Math.max(a, b) ? { foto: a, bls: b } : null;
}

// ---------- Prüfung von Eingaben ----------
const istObjekt = o => o !== null && typeof o === 'object' && !Array.isArray(o);
function felder(o, erlaubt, wo) {
  if (!istObjekt(o)) throw new Fehler(`${wo} hat nicht den erwarteten Aufbau.`);
  for (const k of erlaubt) if (!Object.prototype.hasOwnProperty.call(o, k)) throw new Fehler(`${wo}: Das Feld „${k}“ fehlt.`);
  for (const k of Object.keys(o)) if (!erlaubt.includes(k)) throw new Fehler(`${wo}: Unbekanntes Feld „${String(k).slice(0, 40)}“.`);
}
export function textPruefen(v, wo, max) {
  if (typeof v !== 'string') throw new Fehler(`${wo} muss ein Text sein.`);
  const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) throw new Fehler(`${wo} ist leer.`);
  if (s.length > max) throw new Fehler(`${wo} ist zu lang (höchstens ${max} Zeichen).`);
  return s;
}
export function zahlPruefen(v, wo, max) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Fehler(`${wo} muss eine Zahl sein.`);
  if (v < 0) throw new Fehler(`${wo} darf nicht negativ sein.`);
  if (v > max) throw new Fehler(`${wo} ist unplausibel hoch (höchstens ${max}).`);
  return v;
}
export const MAX_GRAMM = 5000, MAX_KCAL = 20000;

function zeitPruefen(v, jetzt) {
  const m = typeof v === 'string' && /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/.exec(v);
  const d = m && istTag(m[1]) ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new Fehler('„zeit“ ist kein gültiges ISO-Datum mit Zeitzone, z. B. 2026-01-31T12:30:00Z.');
  if (d.getTime() > jetzt.getTime() + 864e5) throw new Fehler('„zeit“ liegt in der Zukunft.');
  return d;
}

/** Prüft den Text aus der Zwischenablage. Wirft Fehler mit verständlicher Meldung. */
export function importPruefen(text, jetzt = new Date()) {
  if (typeof text !== 'string' || !text.trim()) throw new Fehler('Die Zwischenablage ist leer. Tippe in der Foto-Seite zuerst auf „Für Tracking-App kopieren“.');
  if (text.length > 50000) throw new Fehler('Der Text ist zu lang für eine Mahlzeit.');
  let o;
  try { o = JSON.parse(text.trim()); } catch (e) {
    throw new Fehler('Das ist kein Ergebnis der Foto-Seite. Der Text ist unvollständig oder etwas anderes wurde kopiert.');
  }
  if (!istObjekt(o)) throw new Fehler('Das ist kein Ergebnis der Foto-Seite.');
  if (o.format !== 'kalorienfoto-v1') throw new Fehler('Falsches Format. Erwartet wird „kalorienfoto-v1“.');
  felder(o, ['format', 'zeit', 'gericht', 'teile'], 'Import');
  const zeit = zeitPruefen(o.zeit, jetzt);
  const gericht = textPruefen(o.gericht, '„gericht“', 200);
  if (!Array.isArray(o.teile)) throw new Fehler('„teile“ muss eine Liste sein.');
  if (!o.teile.length) throw new Fehler('Der Import enthält keine Bestandteile.');
  if (o.teile.length > 50) throw new Fehler('Zu viele Bestandteile (höchstens 50).');
  const teile = o.teile.map((t, i) => {
    const wo = `Bestandteil ${i + 1}`;
    felder(t, ['name', 'gramm', 'kcal'], wo);
    return {
      name: textPruefen(t.name, `${wo}: „name“`, 120),
      gramm: zahlPruefen(t.gramm, `${wo}: „gramm“`, MAX_GRAMM),
      kcal: zahlPruefen(t.kcal, `${wo}: „kcal“`, MAX_KCAL),
    };
  });
  const schluessel = JSON.stringify([zeit.toISOString(), gericht, teile.map(t => [t.name, t.gramm, t.kcal])]);
  return { zeit, gericht, teile, schluessel };
}

/** Adresse der Foto-Seite: nur Artefakte auf claude.ai, damit der Knopf nirgendwo anders hinführt. */
export function fotoAdressePruefen(text) {
  const m = /^(https:\/\/claude\.ai\/(?:public\/)?artifacts?\/[\w-]+)\/?(?:[?#]\S*)?$/.exec(String(text).trim());
  if (!m) throw new Fehler('Bitte die vollständige Adresse deines Claude-Artefakts eintragen: https://claude.ai/artifact/…');
  return m[1];
}

/** „1,5“ oder „1.5“ -> 1.5; leer -> null; Unsinn -> NaN */
export function zahlLesen(s) {
  s = String(s).trim();
  if (!s) return null;
  return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
}

/** Prüft einen Eintrag vor dem Speichern und beim Zurückspielen einer Sicherung. */
export function eintragPruefen(e, kenntBls) {
  const wo = 'Eintrag';
  if (!istObjekt(e)) throw new Fehler('Ein Eintrag hat nicht den erwarteten Aufbau.');
  if (typeof e.id !== 'string' || !/^[\w-]{1,64}$/.test(e.id)) throw new Fehler(`${wo}: ungültige Kennung.`);
  if (!istTag(e.datum)) throw new Fehler(`${wo}: Das Datum ist ungültig.`);
  if (!MAHLZEITEN.includes(e.mahlzeit)) throw new Fehler(`${wo}: Die Mahlzeit ist ungültig.`);
  if (!Array.isArray(e.teile) || !e.teile.length) throw new Fehler('Mindestens ein Bestandteil ist nötig.');
  if (e.teile.length > 100) throw new Fehler('Zu viele Bestandteile.');
  const r = {
    id: e.id, datum: e.datum, mahlzeit: e.mahlzeit,
    gericht: textPruefen(e.gericht, 'Der Name', 200),
    erstellt: Number.isFinite(e.erstellt) ? e.erstellt : 0,
    teile: e.teile.map(t => {
      if (!istObjekt(t)) throw new Fehler('Ein Bestandteil hat nicht den erwarteten Aufbau.');
      const name = textPruefen(t.name, 'Der Name eines Bestandteils', 120);
      const gramm = zahlPruefen(t.gramm, `${name}: Gramm`, MAX_GRAMM);
      const kcalRef = t.kcalRef == null ? null : zahlPruefen(t.kcalRef, `${name}: kcal`, MAX_KCAL);
      const grammRef = t.grammRef == null ? 0 : zahlPruefen(t.grammRef, `${name}: Gramm`, MAX_GRAMM);
      const bls = typeof t.bls === 'string' && kenntBls(t.bls) ? t.bls : null;
      return { name, gramm, kcalRef, grammRef, bls, geprueft: bls ? t.geprueft === true : false };
    }),
  };
  if (e.importKey != null) {
    if (typeof e.importKey !== 'string' || e.importKey.length > 60000) throw new Fehler(`${wo}: ungültiger Import-Schlüssel.`);
    r.importKey = e.importKey;
  }
  return r;
}

export const SICHERUNG = 'ernaehrungstagebuch-sicherung-v1';
export function sicherungPruefen(text, kenntBls) {
  let o;
  try { o = JSON.parse(text); } catch (e) { throw new Fehler('Die Datei ist keine gültige Sicherung (kein JSON).'); }
  if (!istObjekt(o) || o.format !== SICHERUNG) throw new Fehler('Die Datei ist keine Sicherung dieser App.');
  if (!Array.isArray(o.eintraege) || !Array.isArray(o.zuordnungen)) throw new Fehler('Die Sicherung ist unvollständig.');
  const eintraege = o.eintraege.map((e, i) => {
    try { return eintragPruefen(e, kenntBls); } catch (f) { throw new Fehler(`Sicherung, Eintrag ${i + 1}: ${f.message}`); }
  });
  const ids = new Set(eintraege.map(e => e.id));
  if (ids.size !== eintraege.length) throw new Fehler('Die Sicherung enthält doppelte Einträge.');
  const zuordnungen = o.zuordnungen.map(z => {
    if (!istObjekt(z) || typeof z.name !== 'string' || !z.name || z.name.length > 200 || !(z.bls === null || typeof z.bls === 'string')) throw new Fehler('Die Sicherung enthält eine ungültige Zuordnung.');
    return { name: z.name, bls: z.bls };
  }).filter(z => z.bls === null || kenntBls(z.bls));
  return { eintraege, zuordnungen };
}
