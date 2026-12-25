// Alles bleibt in der IndexedDB dieses Geräts.
import { Fehler } from './kern.js';

let db;
const warte = r => new Promise((ok, nein) => { r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
function fertig(tx) {
  return new Promise((ok, nein) => {
    tx.oncomplete = () => ok();
    tx.onabort = () => nein(tx.error || new Error('Abbruch'));
  });
}
export async function oeffnen(name = 'ernaehrungstagebuch') {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => {
    const e = r.result.createObjectStore('eintraege', { keyPath: 'id' });
    e.createIndex('datum', 'datum');
    e.createIndex('importKey', 'importKey', { unique: true }); // verhindert doppeltes Einfügen auch bei Doppeltipp
    r.result.createObjectStore('zuordnungen', { keyPath: 'name' });
    r.result.createObjectStore('einstellungen', { keyPath: 'id' });
  };
  db = await warte(r);
  db.onversionchange = () => db.close();
}
const lese = (s, f) => warte(f(db.transaction(s).objectStore(s)));

export const alleEintraege = () => lese('eintraege', s => s.getAll());
export const zeitraum = (von, bis) => lese('eintraege', s => s.index('datum').getAll(IDBKeyRange.bound(von, bis)));
export const nachImport = key => lese('eintraege', s => s.index('importKey').get(key));
export const alleZuordnungen = () => lese('zuordnungen', s => s.getAll());
export const einstellung = async id => (await lese('einstellungen', s => s.get(id)))?.wert;
export async function setzeEinstellung(id, wert) {
  const tx = db.transaction('einstellungen', 'readwrite');
  tx.objectStore('einstellungen').put({ id, wert });
  await fertig(tx);
}

/** Speichert Eintrag und gemerkte Zuordnungen zusammen: alles oder nichts. */
export async function speichern(eintrag, zuordnungen = [], neu = true) {
  const tx = db.transaction(['eintraege', 'zuordnungen'], 'readwrite');
  const ende = fertig(tx);
  const s = tx.objectStore('eintraege');
  if (neu) s.add(eintrag); else s.put(eintrag);
  for (const z of zuordnungen) tx.objectStore('zuordnungen').put(z);
  try { await ende; } catch (e) {
    if (e && e.name === 'ConstraintError') throw new Fehler('Diese Mahlzeit wurde bereits eingefügt.');
    if (e && e.name === 'QuotaExceededError') throw new Fehler('Der Speicher des Geräts ist voll. Der Eintrag wurde nicht gespeichert.');
    throw e;
  }
}
export async function loeschen(id) {
  const tx = db.transaction('eintraege', 'readwrite');
  tx.objectStore('eintraege').delete(id);
  await fertig(tx);
}
/** Sicherung einspielen. ersetzen=false: nur fehlende Einträge ergänzen. */
export async function einspielen({ eintraege, zuordnungen }, ersetzen) {
  const tx = db.transaction(['eintraege', 'zuordnungen'], 'readwrite');
  const ende = fertig(tx);
  const e = tx.objectStore('eintraege'), z = tx.objectStore('zuordnungen');
  let neu = 0;
  try {
    if (ersetzen) { e.clear(); z.clear(); }
    const da = ersetzen ? [] : await warte(e.getAll());
    const ids = new Set(da.map(x => x.id)), keys = new Set(da.map(x => x.importKey).filter(Boolean));
    const namen = new Set(ersetzen ? [] : await warte(z.getAllKeys()));
    for (const x of eintraege) {
      if (ids.has(x.id) || (x.importKey && keys.has(x.importKey))) continue;
      e.add(x); neu++;
      if (x.importKey) keys.add(x.importKey);
    }
    for (const x of zuordnungen) if (!namen.has(x.name)) z.put(x);
  } catch (f) { try { tx.abort(); } catch (g) { /* schon beendet */ } await ende.catch(() => {}); throw f; }
  await ende;
  return neu;
}
export async function vergessen(name) {
  const tx = db.transaction('zuordnungen', 'readwrite');
  tx.objectStore('zuordnungen').delete(name);
  await fertig(tx);
}
