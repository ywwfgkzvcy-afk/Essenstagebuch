import * as K from './kern.js';
import * as DB from './speicher.js';
import { Suche, schluessel } from './suche.js';
import { wochenDiagramm } from './diagramm.js';

const $ = id => document.getElementById(id);
const heute = () => K.tagVon(new Date());
const zustand = { tab: 'tag', tag: heute(), montag: K.montagVon(heute()), wert: 'kcal', wochentag: null };
let bls = null;            // {spalten, version, quelle, ...}
const lebensmittel = new Map();
let suche = null;
let fotoAdresse = null;    // liegt nur in der IndexedDB, nie im Code
let gemerkt = new Map();   // Name -> BLS-Code oder null
const finde = code => lebensmittel.get(code) || null;
const kennt = code => lebensmittel.has(code);

// ---------- kleine Helfer ----------
/** Baut Elemente. Text kommt immer über textContent, nie als HTML. */
function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter(k => k != null && k !== false));
  return e;
}
const knopf = (text, onclick, cls = 'btn', extra = {}) => el('button', { type: 'button', class: cls, onclick, ...extra }, text);
const zahl = (v, stellen) => v.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: stellen });
function menge(v, einheit) {
  if (einheit === 'kcal') return `${zahl(Math.round(v), 0)} kcal`;
  return v > 0 && v < 0.05 ? `< 0,1 ${einheit}` : `${zahl(v, 1)} ${einheit}`;
}
/** Mindestwert: kleine Mengen genauer statt „< 0,1“. */
const mindest = (v, einheit) => (v < 0.05 ? `${zahl(v, 2)} ${einheit}` : menge(v, einheit));
/** Summe als Text: exakt, „mind. …“ oder „unbekannt“. */
const summenText = (s, einheit) => (s.w == null ? 'unbekannt' : s.vollstaendig ? menge(s.w, einheit) : `mind. ${mindest(s.w, einheit)}`);
const datumText = (tag, opt) => K.alsDatum(tag).toLocaleDateString('de-DE', opt);
const tagTitel = tag => (tag === heute() ? 'Heute' : tag === K.tagPlus(heute(), -1) ? 'Gestern' : datumText(tag, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));

let meldungUhr;
function melde(text) {
  const m = $('meldung');
  // Ein offener Dialog liegt über allem anderen, daher zieht die Meldung mit um.
  (document.querySelector('dialog[open]') || document.body).append(m);
  m.textContent = text; m.hidden = false;
  clearTimeout(meldungUhr);
  meldungUhr = setTimeout(() => { m.hidden = true; }, 4500);
}
const fehlerText = e => (e instanceof K.Fehler ? e.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.');
function schliesse(d) { if (d.contains($('meldung'))) document.body.append($('meldung')); d.close(); d.replaceChildren(); }

// ---------- Nährwerttabelle ----------
function naehrwertTabelle(teile) {
  const zeilen = [];
  for (const n of K.NAEHRWERTE) {
    const s = K.summe(teile, finde, n.id);
    if (n.gruppe) zeilen.push(el('tr', { class: 'gr' }, el('th', { colspan: 2, scope: 'colgroup' }, n.gruppe)));
    zeilen.push(el('tr', { class: `e${n.ebene}${s.w == null ? ' offen' : ''}` }, el('th', { scope: 'row' }, n.name), el('td', {}, summenText(s, n.einheit))));
  }
  return el('table', {}, el('tbody', {}, zeilen));
}
function kopfWerte(teile) {
  return el('div', { class: 'werte' }, [['eiweiss', 'Eiweiß'], ['fett', 'Fett'], ['kh', 'Kohlenhydr.'], ['ballast', 'Ballastst.']].map(([id, name]) => {
    const s = K.summe(teile, finde, id);
    return el('div', {}, el('b', {}, s.w == null ? '?' : s.vollstaendig ? menge(s.w, 'g') : `≥ ${mindest(s.w, 'g')}`), el('span', {}, name));
  }));
}
const ohneBls = teile => teile.filter(t => !finde(t.bls) || K.ohneGewicht(t)).length;
function offenHinweis(teile) {
  const n = ohneBls(teile);
  return n ? el('p', { class: 'hinweis' }, `Unvollständig: ${n === 1 ? 'Ein Bestandteil hat' : `${n} Bestandteile haben`} keine BLS-Zuordnung oder kein Gewicht. Dort sind nur die kcal bekannt oder gar nichts.`) : null;
}

// ---------- Tagebuch ----------
let zeichenNr = 0;
async function zeichne() {
  const nr = ++zeichenNr;
  for (const b of $('tabs').children) if (b.dataset.tab === zustand.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  const inhalt = await ({ tag: tagSeite, woche: wochenSeite, mehr: mehrSeite })[zustand.tab]();
  if (nr === zeichenNr) $('ansicht').replaceChildren(...inhalt.filter(Boolean));
}
const kopf = (zurueck, titel, vor) => el('div', { class: 'kopf' }, knopf('‹', zurueck, 'rund', { 'aria-label': 'Zurück' }), el('h1', {}, titel), knopf('›', vor, 'rund', { 'aria-label': 'Weiter' }));

async function tagSeite() {
  const liste = (await DB.zeitraum(zustand.tag, zustand.tag)).sort((a, b) => a.erstellt - b.erstellt);
  const teile = liste.flatMap(e => e.teile);
  const springe = n => { zustand.tag = K.tagPlus(zustand.tag, n); zeichne(); };
  const kcal = K.summe(teile, finde, 'kcal');
  return [
    kopf(() => springe(-1), tagTitel(zustand.tag), () => springe(1)),
    el('div', { class: 'card' },
      liste.length
        ? [el('div', { class: 'gross' }, summenText(kcal, 'kcal')), kopfWerte(teile), offenHinweis(teile),
          el('details', {}, el('summary', {}, 'Alle Nährwerte'), naehrwertTabelle(teile))]
        : el('p', { class: 'mut' }, 'Noch nichts eingetragen.')),
    el('div', { class: 'card' },
      fotoAdresse
        ? el('a', { class: 'btn', href: fotoAdresse, target: '_blank', rel: 'noopener noreferrer' }, 'Foto machen')
        : knopf('Foto machen', () => { zustand.tab = 'mehr'; zeichne().then(() => { $('fotoAdresse').focus(); melde('Trage einmalig die Adresse deiner Foto-Seite ein.'); }); }),
      el('p', { class: 'mut tipp' }, 'Ergebnis kopiert? „Einfügen“ tippen, dann auf die kleine Blase „Einsetzen“.'),
      el('div', { class: 'zwei stapel' }, knopf('Einfügen', ausZwischenablage, 'btn sec'), knopf('Von Hand', () => editor(leererEintrag(), { neu: true }), 'btn sec'))),
    ...K.MAHLZEITEN.map(m => {
      const e = liste.filter(x => x.mahlzeit === m);
      return e.length ? el('div', { class: 'card' }, el('h2', {}, m), e.map(eintragZeile)) : null;
    }),
  ];
}
function eintragZeile(e) {
  const offen = ohneBls(e.teile), vor = e.teile.filter(t => finde(t.bls) && !t.geprueft).length;
  const info = [e.teile.length === 1 ? '1 Bestandteil' : `${e.teile.length} Bestandteile`, offen ? `${offen} unvollständig` : '', vor ? `${vor} ungeprüft` : ''].filter(Boolean).join(' · ');
  return el('button', { type: 'button', class: 'eintrag', onclick: () => editor(structuredClone(e), { neu: false }) },
    el('span', {}, e.gericht, el('small', {}, info)), el('span', {}, summenText(K.summe(e.teile, finde, 'kcal'), 'kcal')));
}

// ---------- Einfügen ----------
async function ausZwischenablage() {
  if (document.querySelector('dialog[open]')) return;
  let text = '';
  // iOS zeigt erst eine kleine Blase „Einsetzen“ und hält die Seite solange an (Hinweis steht deshalb fest bei den Knöpfen).
  try { text = await navigator.clipboard.readText(); } catch (e) { /* abgelehnt oder nicht möglich: Textfeld */ }
  if (document.querySelector('dialog[open]')) return; // zweimal getippt: der andere Aufruf war schneller
  if (!text || !text.trim()) return einfuegeDialog('', ''); // iOS meldet auch bei Ablehnung manchmal nur „leer“
  try { await uebernimm(text); } catch (e) { einfuegeDialog(text.length <= 50000 ? text : '', fehlerText(e)); }
}
function einfuegeDialog(text, hinweis) {
  const d = $('einfuegen');
  const feld = el('textarea', { value: text, autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
  const fehler = el('p', { class: 'fehler', role: 'alert' }, hinweis);
  const pruefen = async () => { try { const o = await vorbereiten(feld.value); schliesse(d); editor(o, { neu: true, ausFoto: true }); } catch (e) { fehler.textContent = fehlerText(e); } };
  // Einsetzen ersetzt den Inhalt und prüft sofort, „Prüfen“ ist nur noch für Handarbeit nötig.
  feld.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain');
    if (!t) return;
    e.preventDefault(); feld.value = t; pruefen();
  });
  d.replaceChildren(el('div', { class: 'blatt' },
    el('div', { class: 'kopf' }, el('h1', {}, 'Ergebnis einfügen')),
    el('p', {}, 'Tippe in das Feld und dann auf „Einsetzen“. Die Vorschau öffnet sich von selbst.'), fehler,
    el('label', {}, 'Text aus der Foto-Seite', feld),
    el('div', { class: 'stapel' },
      knopf('Prüfen', pruefen),
      knopf('Abbrechen', () => schliesse(d), 'btn sec'))));
  d.showModal();
}
async function vorbereiten(text) {
  const imp = K.importPruefen(text);
  const da = await DB.nachImport(imp.schluessel);
  if (da) throw new K.Fehler(`Bereits eingefügt: „${da.gericht}“ am ${datumText(da.datum, { day: 'numeric', month: 'long', year: 'numeric' })}.`);
  return {
    id: crypto.randomUUID(), datum: K.tagVon(imp.zeit), mahlzeit: K.mahlzeitFuer(imp.zeit), gericht: imp.gericht, erstellt: Date.now(), importKey: imp.schluessel,
    teile: imp.teile.map(t => mitVorschlag({ name: t.name, gramm: t.gramm, kcalRef: t.kcal, grammRef: t.gramm, bls: null, geprueft: false })),
  };
}
async function uebernimm(text) { editor(await vorbereiten(text), { neu: true, ausFoto: true }); }

/** Gemerkte Zuordnung hat Vorrang, sonst Vorschlag aus dem Namen. */
function mitVorschlag(t) {
  const key = schluessel(t.name);
  t.gemerkt = false;
  if (!key) { t.bls = null; t.geprueft = false; return t; }
  if (gemerkt.has(key)) { t.bls = gemerkt.get(key); t.geprueft = true; t.gemerkt = true; return t; }
  const dichte = t.grammRef > 0 && t.kcalRef != null ? t.kcalRef / t.grammRef * 100 : null;
  t.bls = suche.vorschlag(t.name, dichte)?.code || null;
  t.geprueft = false;
  return t;
}
function leererEintrag() {
  return { id: crypto.randomUUID(), datum: zustand.tag, mahlzeit: K.mahlzeitFuer(new Date()), gericht: '', erstellt: Date.now(), teile: [leeresTeil()] };
}
const leeresTeil = () => ({ name: '', gramm: null, kcalRef: null, grammRef: 0, bls: null, geprueft: false });

// ---------- Vorschau / Editor ----------
function editor(eintrag, { neu, ausFoto = false }) {
  const d = $('editor');
  let geaendert = false, speichert = false;
  const merke = () => { geaendert = true; };
  const gericht = el('input', { value: eintrag.gericht, maxlength: 200, placeholder: 'z. B. Nudeln mit Tomatensauce', autocomplete: 'off', oninput: merke });
  const datum = el('input', { type: 'date', value: eintrag.datum, onchange: merke });
  const mahlzeit = el('select', { onchange: merke }, K.MAHLZEITEN.map(m => el('option', { value: m }, m)));
  mahlzeit.value = eintrag.mahlzeit;
  const liste = el('div'), summen = el('div', { class: 'card' }), fehler = el('p', { class: 'fehler', role: 'alert' });
  const gueltige = () => eintrag.teile.filter(t => Number.isFinite(t.gramm));

  function zeichneSumme() {
    const teile = gueltige();
    const offen = summen.querySelector('details')?.open;
    summen.replaceChildren(...[el('div', { class: 'gross' }, teile.length ? summenText(K.summe(teile, finde, 'kcal'), 'kcal') : '–'), teile.length ? kopfWerte(teile) : null, offenHinweis(teile),
      el('details', { open: offen }, el('summary', {}, 'Alle Nährwerte'), naehrwertTabelle(teile))].filter(Boolean));
  }
  function teilKarte(t) {
    const karte = el('div', { class: 'teil' });
    const neuZeichnen = () => { karte.replaceWith(teilKarte(t)); zeichneSumme(); };
    const lm = finde(t.bls);
    const name = el('input', {
      value: t.name, maxlength: 120, autocomplete: 'off', placeholder: 'z. B. Reis gekocht', oninput: () => { t.name = name.value; merke(); },
      onchange: () => { if (!t.geprueft || t.gemerkt) { mitVorschlag(t); neuZeichnen(); } },
    });
    const info = el('p', { class: 'mut' });
    const zeichneInfo = () => {
      const eigen = Number.isFinite(t.gramm) ? K.kcalEigen(t) : null, ab = Number.isFinite(t.gramm) ? K.abweichung(t, lm) : null;
      const og = K.ohneGewicht(t);
      info.className = ab || og ? 'hinweis' : 'mut';
      info.textContent = og ? `Gewicht fehlt. Bitte Gramm eintragen, bis dahin zählen nur die geschätzten ${menge(t.kcalRef, 'kcal')}.` : ab ? `Große Abweichung: Foto ${menge(ab.foto, 'kcal')}, BLS ${menge(ab.bls, 'kcal')}. Zuordnung oder Gramm prüfen.`
        : lm && eigen != null && Number.isFinite(t.gramm) ? `Ursprüngliche Schätzung: ${menge(eigen, 'kcal')}` : t.gramm === 0 ? 'Bei 0 g zählt dieser Bestandteil keine Nährstoffe.' : '';
      info.hidden = !info.textContent;
    };
    const kcal = el('input', { inputmode: 'decimal', autocomplete: 'off' });
    const zeigeKcal = () => {
      const v = Number.isFinite(t.gramm) ? K.teilWert(t, lm, 'kcal').w : (lm ? null : t.kcalRef);
      kcal.value = v == null || !Number.isFinite(v) ? '' : String(Math.round(v));
      kcal.disabled = !!lm; kcal.placeholder = lm ? '' : 'unbekannt';
    };
    const gramm = el('input', {
      inputmode: 'decimal', autocomplete: 'off', value: t.gramm == null || Number.isNaN(t.gramm) ? '' : String(t.gramm).replace('.', ','),
      oninput: () => {
        const v = K.zahlLesen(gramm.value); t.gramm = v; merke();
        gramm.setAttribute('aria-invalid', Number.isNaN(v) || v > K.MAX_GRAMM);
        zeigeKcal(); zeichneInfo(); zeichneSumme();
      },
      // Erst die fertige Zahl gilt als Bezugsgewicht, nicht schon die erste getippte Ziffer.
      onchange: () => { if (t.gramm > 0 && !t.grammRef && t.kcalRef != null) t.grammRef = t.gramm; },
    });
    kcal.addEventListener('input', () => {
      const v = K.zahlLesen(kcal.value); merke();
      kcal.setAttribute('aria-invalid', Number.isNaN(v) || v > K.MAX_KCAL);
      t.kcalUngueltig = Number.isNaN(v) || v > K.MAX_KCAL;
      if (!t.kcalUngueltig) { t.kcalRef = v; t.grammRef = Number.isFinite(t.gramm) ? t.gramm : 0; }
      zeichneSumme();
    });
    zeigeKcal(); zeichneInfo();
    const status = lm ? (t.gemerkt ? 'gemerkt' : t.geprueft ? 'bestätigt' : 'Vorschlag, bitte prüfen') : 'keine Nährwerte, tippen zum Suchen';
    karte.append(
      el('label', {}, 'Bestandteil', name),
      el('div', { class: 'zeile' }, el('label', {}, 'Gramm', gramm), el('label', {}, 'kcal', kcal),
        knopf('✕', () => { eintrag.teile.splice(eintrag.teile.indexOf(t), 1); merke(); karte.remove(); zeichneSumme(); }, 'rund', { 'aria-label': `${t.name || 'Bestandteil'} löschen` })),
      el('div', { class: 'bls' },
        el('button', {
          type: 'button', onclick: () => blsAuswahl(t, code => {
            t.bls = code; t.geprueft = true; t.gemerkt = false; merke();
            if (code && !t.name.trim()) t.name = finde(code).name.slice(0, 120);
            neuZeichnen();
          }),
        }, lm ? lm.name : 'Ohne BLS-Zuordnung', el('small', {}, status)),
        lm && !t.geprueft ? knopf('Passt', () => { t.geprueft = true; merke(); neuZeichnen(); }, 'klein') : null),
      info);
    return karte;
  }
  async function sichern() {
    if (speichert) return;
    speichert = true; fehler.textContent = '';
    try {
      for (const t of eintrag.teile) {
        const n = t.name.trim() || 'Bestandteil';
        if (!t.name.trim()) throw new K.Fehler('Ein Bestandteil hat keinen Namen.');
        if (t.gramm == null || Number.isNaN(t.gramm)) throw new K.Fehler(`${n}: Bitte die Gramm als Zahl angeben.`);
        if (t.kcalUngueltig) throw new K.Fehler(`${n}: Bitte die kcal als Zahl angeben.`);
      }
      const fertig = K.eintragPruefen({
        ...eintrag, datum: datum.value, mahlzeit: mahlzeit.value,
        gericht: gericht.value.trim() || eintrag.teile.map(t => t.name.trim()).join(', ').slice(0, 200),
      }, kennt);
      // Nur was du selbst gewählt oder bestätigt hast, wird gemerkt.
      const merken = eintrag.teile.filter(t => t.geprueft && !t.gemerkt && schluessel(t.name)).map(t => ({ name: schluessel(t.name), bls: t.bls }));
      await DB.speichern(fertig, merken, neu);
      for (const z of merken) gemerkt.set(z.name, z.bls);
      zustand.tag = fertig.datum; zustand.tab = 'tag';
      schliesse(d); await zeichne(); melde('Gespeichert.');
      navigator.storage?.persist?.().catch(() => {});
    } catch (e) { fehler.textContent = fehlerText(e); fehler.scrollIntoView({ block: 'center' }); } finally { speichert = false; }
  }
  const zu = () => { if (!(geaendert || ausFoto) || confirm('Schließen, ohne zu speichern?')) schliesse(d); };
  d.oncancel = e => { e.preventDefault(); zu(); };
  liste.append(...eintrag.teile.map(teilKarte));
  zeichneSumme();
  d.replaceChildren(el('div', { class: 'blatt' },
    el('div', { class: 'kopf' }, el('h1', {}, ausFoto ? 'Vorschau' : neu ? 'Neue Mahlzeit' : 'Mahlzeit'), knopf('✕', zu, 'rund', { 'aria-label': 'Schließen' })),
    el('div', { class: 'card' }, el('label', {}, 'Name', gericht), el('div', { class: 'zwei stapel' }, el('label', {}, 'Datum', datum), el('label', {}, 'Mahlzeit', mahlzeit))),
    el('div', { class: 'card' }, el('h2', {}, 'Bestandteile'), liste,
      knopf('Bestandteil ergänzen', () => { const t = leeresTeil(); eintrag.teile.push(t); merke(); const k = teilKarte(t); liste.append(k); k.querySelector('input').focus(); }, 'btn sec')),
    summen, fehler,
    el('div', { class: 'stapel' }, knopf('Speichern', sichern),
      neu ? null : knopf('Mahlzeit löschen', async () => {
        if (!confirm(`„${eintrag.gericht}“ endgültig löschen?`)) return;
        try { await DB.loeschen(eintrag.id); schliesse(d); await zeichne(); melde('Gelöscht.'); } catch (e) { fehler.textContent = fehlerText(e); }
      }, 'btn gefahr'))));
  d.showModal(); d.scrollTop = 0;
}

// ---------- BLS-Auswahl ----------
function blsAuswahl(t, waehle) {
  const d = $('auswahl'), treffer = el('div');
  const dichte = t.grammRef > 0 && t.kcalRef != null ? t.kcalRef / t.grammRef * 100 : null;
  const feld = el('input', { type: 'search', value: t.name, placeholder: 'Lebensmittel suchen', autocomplete: 'off', oninput: () => zeige() });
  const nimm = code => { schliesse(d); waehle(code); };
  function zeige() {
    const l = suche.finde(feld.value, { kcal100: feld.value === t.name ? dichte : null, max: 40 });
    treffer.replaceChildren(...(l.length ? l.map(({ l: x }) => el('button', { type: 'button', class: 'treffer', onclick: () => nimm(x.code) }, x.name,
      el('small', {}, `je 100 g: ${['kcal', 'eiweiss', 'fett', 'kh'].map((id, i) => ['', 'Eiweiß ', 'Fett ', 'KH '][i] + (x[id] == null ? 'unbekannt' : menge(x[id], i ? 'g' : 'kcal'))).join(' · ')}`)))
      : [el('p', { class: 'mut' }, 'Nichts gefunden. Versuche ein allgemeineres Wort, z. B. „Brot“ statt Markenname.')]));
  }
  zeige();
  d.oncancel = e => { e.preventDefault(); schliesse(d); };
  d.replaceChildren(el('div', { class: 'blatt' },
    el('div', { class: 'kopf' }, el('h1', {}, 'Zuordnen'), knopf('✕', () => schliesse(d), 'rund', { 'aria-label': 'Schließen' })),
    el('label', {}, 'Suche im Bundeslebensmittelschlüssel', feld),
    el('p', { class: 'mut' }, 'Achte auf roh oder gekocht: Das Gewicht auf dem Teller ist meist gekocht.'),
    el('div', { class: 'card' }, treffer),
    knopf('Ohne Zuordnung lassen', () => nimm(null), 'btn sec')));
  d.showModal(); d.scrollTop = 0;
}

// ---------- Woche ----------
async function wochenSeite() {
  const mo = zustand.montag, so = K.tagPlus(mo, 6), n = K.NAEHRWERTE.find(x => x.id === zustand.wert);
  const eintraege = await DB.zeitraum(mo, so);
  const w = K.woche(eintraege, mo, finde, n.id);
  const springe = x => { zustand.montag = K.tagPlus(mo, x); zustand.wochentag = null; zeichne(); };
  const text = t => (t.teile ? summenText(t, n.einheit) : 'kein Eintrag');
  const wahl = el('select', { onchange: () => { zustand.wert = wahl.value; zeichne(); } }, K.NAEHRWERTE.map(x => el('option', { value: x.id }, x.lang || x.name)));
  wahl.value = n.id;
  const gew = w.tage.find(t => t.tag === zustand.wochentag);
  const praefix = w.vollstaendig ? '' : 'mind. ';
  return [
    kopf(() => springe(-7), `${datumText(mo, { day: 'numeric', month: 'short' })} – ${datumText(so, { day: 'numeric', month: 'short' })}`, () => springe(7)),
    el('div', { class: 'card' }, el('label', {}, 'Nährwert', wahl)),
    !eintraege.length ? el('div', { class: 'card' }, el('p', { class: 'mut' }, 'In dieser Woche ist nichts eingetragen.')) : null,
    eintraege.length ? el('div', { class: 'card' },
      el('div', { class: 'zwei' },
        el('div', {}, el('span', { class: 'mut' }, 'Schnitt pro Tag'), el('div', { class: 'gross mittel' }, w.schnitt == null ? 'unbekannt' : praefix + menge(w.schnitt, n.einheit))),
        el('div', {}, el('span', { class: 'mut' }, 'Woche gesamt'), el('div', { class: 'gross mittel' }, w.gesamt == null ? 'unbekannt' : praefix + menge(w.gesamt, n.einheit)))),
      el('p', { class: 'mut' }, `Schnitt über ${w.anzahl === 1 ? '1 Tag' : `${w.anzahl} Tage`} mit bekanntem Wert.`),
      w.gesamt == null ? null : wochenDiagramm({
        tage: w.tage.map(t => ({ ...t, text: text(t), titel: datumText(t.tag, { weekday: 'long', day: 'numeric', month: 'long' }) })),
        schnitt: w.schnitt, schnittText: `Schnitt ${menge(w.schnitt, n.einheit)}`, gewaehlt: zustand.wochentag,
        beschreibung: `${n.lang || n.name} je Tag`, waehle: tag => { zustand.wochentag = tag; zeichne(); },
      }),
      gew ? el('div', { class: 'kopf' }, el('span', {}, `${datumText(gew.tag, { weekday: 'long' })}: ${text(gew)}`), knopf('Tag öffnen', () => { zustand.tag = gew.tag; zustand.tab = 'tag'; zeichne(); }, 'klein')) : null,
      w.vollstaendig ? null : el('p', { class: 'hinweis' }, 'Unvollständig. Schraffierte Balken sind Mindestwerte, weil Angaben fehlen.')) : null,
    eintraege.length ? el('div', { class: 'card' }, el('h2', {}, `${n.lang || n.name} je Tag`), el('table', {}, el('tbody', {}, w.tage.map(t => el('tr', { class: t.w == null ? 'offen' : '' },
      el('th', { scope: 'row' }, datumText(t.tag, { weekday: 'short', day: 'numeric', month: 'short' })), el('td', {}, text(t))))))) : null,
  ];
}

// ---------- Mehr ----------
async function mehrSeite() {
  const [anzahl, letzte, dauerhaft] = [(await DB.alleEintraege()).length, await DB.einstellung('sicherung'), await navigator.storage?.persisted?.().catch(() => false)];
  const datei = el('input', { type: 'file', accept: '.json,application/json', onchange: async () => { const f = datei.files[0]; datei.value = ''; if (f) await zurueckspielen(f); } });
  const namen = [...gemerkt].sort((a, b) => a[0].localeCompare(b[0], 'de'));
  const adresse = el('input', { id: 'fotoAdresse', type: 'url', value: fotoAdresse || '', placeholder: 'https://claude.ai/artifact/…', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const adressFehler = el('p', { class: 'fehler', role: 'alert' });
  return [
    el('div', { class: 'kopf' }, el('h1', {}, 'Mehr')),
    el('div', { class: 'card' }, el('h2', {}, 'Foto-Seite'),
      el('p', {}, 'Der Knopf „Foto machen“ öffnet dein Claude-Artefakt. Das Foto geht dort an Claude, nicht an diese App. Tippe dort auf „Für Tracking-App kopieren“, schließe das Fenster und tippe hier auf „Einfügen“.'),
      el('label', {}, 'Adresse', adresse), adressFehler,
      el('div', { class: 'stapel' }, knopf('Adresse speichern', async () => {
        try {
          const neu = adresse.value.trim() || !fotoAdresse ? K.fotoAdressePruefen(adresse.value) : null; // leer = entfernen, falls eine da ist
          await DB.setzeEinstellung('fotoAdresse', neu); fotoAdresse = neu;
          if (neu) { zustand.tab = 'tag'; await zeichne(); }
          melde(neu ? 'Adresse gespeichert.' : 'Adresse entfernt.'); adressFehler.textContent = '';
        } catch (e) { adressFehler.textContent = fehlerText(e); }
      }, 'btn sec'))),
    el('div', { class: 'card' }, el('h2', {}, 'Sicherung'),
      el('p', {}, 'Deine Einträge liegen nur auf diesem Gerät. Löschst du die App vom Home-Bildschirm, sind sie weg. Sichere sie deshalb regelmäßig.'),
      el('p', { class: 'mut' }, `${anzahl} Einträge. Letzte Sicherung: ${letzte ? new Date(letzte).toLocaleDateString('de-DE') : 'noch keine'}.`),
      el('div', { class: 'stapel' }, knopf('Sicherung speichern', sicherungSpeichern), el('label', {}, 'Sicherung zurückspielen', datei))),
    el('div', { class: 'card' }, el('h2', {}, 'Gemerkte Zuordnungen'),
      namen.length ? el('details', {}, el('summary', {}, `${namen.length} anzeigen`), namen.map(([name, code]) => el('div', { class: 'kopf' },
        el('span', {}, name, el('br'), el('span', { class: 'mut' }, code ? finde(code)?.name || 'unbekannt' : 'ohne Zuordnung')),
        knopf('Vergessen', async () => { try { await DB.vergessen(name); gemerkt.delete(name); zeichne(); } catch (e) { melde(fehlerText(e)); } }, 'klein')))) : el('p', { class: 'mut' }, 'Noch keine. Bestätige in der Vorschau einen Vorschlag mit „Passt“ oder wähle selbst.')),
    el('div', { class: 'card' }, el('h2', {}, 'Datenschutz'),
      el('p', {}, 'Die App enthält keine KI, kein Tracking und keine fremden Skripte. Sie sendet nichts und bekommt nie ein Foto, nur den eingefügten Text. „Foto machen“ öffnet eine getrennte Seite bei Claude.'),
      el('p', { class: 'mut' }, dauerhaft ? 'Der Speicher ist als dauerhaft markiert.' : 'Der Speicher ist noch nicht als dauerhaft markiert. Lege die App auf den Home-Bildschirm.')),
    el('div', { class: 'card' }, el('h2', {}, 'Nährwerte'),
      el('p', {}, 'Mit BLS-Zuordnung zählt der BLS-Wert mal Gramm. Ohne Zuordnung zählen nur die geschätzten kcal, alles andere ist unbekannt.'),
      el('p', {}, '„mind.“ bedeutet: Für einen Teil fehlen Angaben, der echte Wert ist gleich oder höher. Spuren und Werte unter der Nachweisgrenze zählen als 0.'),
      el('p', {}, 'Mengen aus Fotos sind grobe Schätzungen.'),
      el('p', { class: 'mut' }, `Quelle: ${bls.quelle}`),
      el('p', { class: 'mut' }, 'Lizenz: ', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/deed.de', rel: 'noopener noreferrer', target: '_blank' }, 'CC BY 4.0'), `. Änderungen: ${bls.aenderungen}`)),
  ];
}
async function sicherungSpeichern() {
  try {
    const daten = { format: K.SICHERUNG, erstellt: new Date().toISOString(), eintraege: await DB.alleEintraege(), zuordnungen: await DB.alleZuordnungen() };
    const f = new File([JSON.stringify(daten, null, 1)], `esstagebuch-${heute()}.json`, { type: 'application/json' });
    if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; throw e; }
    } else {
      const url = URL.createObjectURL(f), a = el('a', { href: url, download: f.name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    await DB.setzeEinstellung('sicherung', Date.now());
    await zeichne(); melde('Sicherung erstellt.');
  } catch (e) { melde(fehlerText(e)); }
}
async function zurueckspielen(datei) {
  try {
    if (datei.size > 50e6) throw new K.Fehler('Die Datei ist zu groß für eine Sicherung.');
    const s = K.sicherungPruefen(await datei.text(), kennt);
    const da = (await DB.alleEintraege()).length;
    let ersetzen = false;
    if (!confirm(`Die Sicherung enthält ${s.eintraege.length} Einträge. Fehlende Einträge ergänzen? Vorhandene bleiben unverändert.`)) {
      if (!da || !confirm(`Stattdessen ALLES ersetzen? Deine ${da} jetzigen Einträge werden gelöscht.`)) return;
      ersetzen = true;
    }
    const neu = await DB.einspielen(s, ersetzen);
    await ladeGemerkte(); await zeichne(); melde(`${neu} Einträge zurückgespielt.`);
  } catch (e) { melde(fehlerText(e)); }
}

// ---------- Start ----------
async function ladeGemerkte() { gemerkt = new Map((await DB.alleZuordnungen()).map(z => [z.name, z.bls])); }
$('tabs').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.tab; if (t) { zustand.tab = t; if (t === 'woche') { zustand.montag = K.montagVon(zustand.tag); zustand.wochentag = null; } zeichne(); scrollTo(0, 0); } });
let letzterTag = heute();
document.addEventListener('visibilitychange', () => { // nach Mitternacht wieder „Heute“ zeigen
  if (document.hidden || heute() === letzterTag) return;
  if (zustand.tag === letzterTag) zustand.tag = heute();
  letzterTag = heute();
  if (!document.querySelector('dialog[open]')) zeichne();
});
async function start() {
  try {
    const [antwort] = await Promise.all([fetch('data/bls.json'), DB.oeffnen()]);
    if (!antwort.ok) throw new Error('BLS');
    bls = await antwort.json();
    for (const z of bls.lebensmittel) { const o = K.blsObjekt(bls.spalten, z); lebensmittel.set(o.code, o); }
    delete bls.lebensmittel;
    suche = new Suche([...lebensmittel.values()]);
    await ladeGemerkte();
    fotoAdresse = await DB.einstellung('fotoAdresse') || null;
    await zeichne();
  } catch (e) {
    console.error(e);
    $('ansicht').replaceChildren(el('div', { class: 'card' }, el('h2', {}, 'Start nicht möglich'), el('p', {}, 'Die App konnte ihre Daten nicht laden. Prüfe beim ersten Start die Internetverbindung und dass Safari nicht im privaten Modus ist.'), knopf('Neu laden', () => location.reload())));
  }
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline-Modus nicht verfügbar', e));
}
start();
