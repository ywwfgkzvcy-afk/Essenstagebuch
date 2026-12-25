#!/usr/bin/env python3
"""Erzeugt data/bls.json aus der offiziellen BLS-4.0-Datei (ZIP von https://blsdb.de/download).

Aufruf:  python3 -I tools/build_bls.py BLS_4_0_2025_DE.zip data/bls.json

Regeln:
- Zahl            -> Zahl (auf 3 Nachkommastellen)
- TR, <LOD, <LOQ  -> 0 (nachgewiesen, aber zu wenig zum Beziffern)
- "-"             -> null (keine Daten, NICHT 0)
- Fettsäuren nach Kettenlänge sind selbst gebildete Summen der Einzelfettsäuren.
  Fehlen einzelne davon, steht die Summe der bekannten da und ein Bit in der
  letzten Spalte sagt, dass sie nur ein Mindestwert ist.
"""
import io, json, re, sys, zipfile
import xml.etree.ElementTree as ET

NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
SHEET = 'BLS_4_0_2025_DE/BLS_4_0_Daten_2025_DE.xlsx'
DIREKT = [('kcal', 'ENERCC'), ('eiweiss', 'PROT625'), ('fett', 'FAT'), ('fs_ges', 'FASAT'),
          ('fs_einf', 'FAMS'), ('fs_mehrf', 'FAPU'), ('omega3', 'FAPUN3'), ('omega6', 'FAPUN6'),
          ('kh', 'CHO'), ('zucker', 'SUGAR'), ('oligo', 'OLSAC'), ('staerke', 'STARCH'),
          ('ballast', 'FIBT')]
KETTEN = [('fs_kurz', 4, 5), ('fs_mittel', 6, 12), ('fs_lang', 13, 99)]
SPUR = {'TR', '<LOD', '<LOQ', '<LOD or <LOQ'}


def zeilen(pfad):
    aussen = zipfile.ZipFile(pfad)
    x = zipfile.ZipFile(io.BytesIO(aussen.read(SHEET)))
    texte = [''.join(t.text or '' for t in si.iter(NS + 't'))
             for si in ET.fromstring(x.read('xl/sharedStrings.xml'))]
    zelle = re.compile(rb'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', re.S)
    for r in re.finditer(rb'<row [^>]*?(?:/>|>(.*?)</row>)', x.read('xl/worksheets/sheet1.xml'), re.S):
        d = {}
        for c in zelle.finditer(r.group(1) or b''):
            v = re.search(rb'<v>(.*?)</v>', c.group(3) or b'')
            if v:
                s = v.group(1).decode()
                d[c.group(1).decode()] = texte[int(s)] if b't="s"' in c.group(2) else float(s)
        yield d


def wert(v):
    if isinstance(v, float):
        return round(v, 3)
    if v in SPUR:
        return 0
    if v == '-':
        return None
    raise ValueError('Unbekannter Zellinhalt: %r' % (v,))


def main(quelle, ziel):
    it = zeilen(quelle)
    kopf = {str(t).split(' ')[0]: sp for sp, t in next(it).items() if re.search(r'\[.*/100g\]$', str(t))}
    fs = {k: int(re.match(r'F(\d+):', k).group(1)) for k in kopf if re.match(r'F\d+:', k)}
    assert len(fs) == 30, len(fs)
    out = []
    for d in it:
        zeile = [d['A'], d['B'].strip()] + [wert(d[kopf[c]]) for _, c in DIREKT]
        fett = zeile[2 + 2]
        bits = 0
        for i, (_, von, bis) in enumerate(KETTEN):
            w = [wert(d[kopf[k]]) for k, n in fs.items() if von <= n <= bis]
            bekannt = [a for a in w if a is not None]
            if fett == 0:
                zeile.append(0)
            elif not bekannt:
                zeile.append(None)
            else:
                zeile.append(round(sum(bekannt), 3))
                if len(bekannt) < len(w):
                    bits |= 1 << i
        out.append(zeile + [bits])
    assert len(out) == 7140 and len({z[0] for z in out}) == 7140
    out = [[int(a) if isinstance(a, float) and a == int(a) else a for a in z] for z in out]
    daten = {
        'version': 'BLS 4.0 (2025)',
        'quelle': 'Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 - Deutsche '
                  'Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0',
        'lizenz': 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/deed.de',
        'aenderungen': 'Auszug: 13 von 138 Nährstoffen; Spuren und Werte unter der Nachweisgrenze als 0; '
                       'Fettsäuren nach Kettenlänge selbst summiert.',
        'spalten': ['code', 'name'] + [k for k, _ in DIREKT] + [k for k, _, _ in KETTEN] + ['mindest'],
        'lebensmittel': out,
    }
    with open(ziel, 'w', encoding='utf-8') as f:
        json.dump(daten, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(*sys.argv[1:3])
