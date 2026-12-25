# Esstagebuch

Ernährungs-Tagebuch als Web-App fürs iPhone. Kein Backend, keine KI, kein Tracking. Alle Einträge bleiben in der IndexedDB des Geräts.

## Ablauf
0. Einmalig: unter „Mehr“ die Adresse des Artefakts eintragen. Sie bleibt auf dem Gerät und steht weder im Code noch in der Sicherung.
1. „Foto machen“ öffnet die Foto-Seite (`Kalorien-Foto.html`, läuft als Claude-Artefakt): Foto schätzen lassen, „Für Tracking-App kopieren“.
2. Esstagebuch: „Einfügen“, Vorschau prüfen, speichern.

## Veröffentlichen
Alle Dateien liegen fertig vor, es gibt keinen Build. Auf GitHub Pages gehören: `index.html`, `app.css`, `manifest.webmanifest`, `sw.js`, `js/`, `data/`, `icons/`.
Danach auf dem iPhone in Safari öffnen: Teilen, „Zum Home-Bildschirm“. Safari und die App auf dem Home-Bildschirm haben getrennte Speicher.

**Bei jeder Änderung `VERSION` in `sw.js` erhöhen**, sonst behalten installierte Apps die alte Fassung.

## Nährwertdaten
`data/bls.json` ist ein Auszug aus:
Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 - Deutsche Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0
Lizenz: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de). Änderungen: 13 von 138 Nährstoffen; Spuren und Werte unter der Nachweisgrenze als 0; Fettsäuren nach Kettenlänge selbst summiert (C4, C6–C12, ab C14).

Neu erzeugen: `python3 -I tools/build_bls.py BLS_4_0_2025_DE.zip data/bls.json`

## Tests
`/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/lauf-jsc.js`
