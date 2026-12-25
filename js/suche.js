// Findet passende BLS-Einträge zu einem freien Namen. Alles lokal, keine KI.

const falten = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const schluessel = s => falten(s).replace(/[^a-z0-9]+/g, ' ').trim();

// Alltagswort (auch österreichisch) -> Wortlaut im BLS
const SYNONYME = {
  nudel: 'teigwaren', nudeln: 'teigwaren', pasta: 'teigwaren', spaghetti: 'teigwaren', penne: 'teigwaren', fusilli: 'teigwaren',
  spagetti: 'teigwaren', makkaroni: 'teigwaren', tagliatelle: 'eierteigwaren', bandnudeln: 'eierteigwaren', eiernudeln: 'eierteigwaren',
  ei: 'huehnerei', eier: 'huehnerei', spiegelei: 'huehnerei gebraten', fruehstuecksei: 'huehnerei gekocht',
  huhn: 'haehnchen', huehnchen: 'haehnchen', hendl: 'haehnchen', huehnerbrust: 'haehnchen brustfilet', haehnchenbrust: 'haehnchen brustfilet',
  haehnchenbrustfilet: 'haehnchen brustfilet', huehnerfilet: 'haehnchen brustfilet', putenbrust: 'pute brust', truthahn: 'pute',
  pommes: 'pommes frites', erdaepfel: 'kartoffel', erdapfel: 'kartoffel', kartoffeln: 'kartoffel', salzkartoffeln: 'kartoffel gekocht',
  erdaepfelpueree: 'kartoffelpueree', paradeiser: 'tomate', tomaten: 'tomate', cherrytomaten: 'tomate', kirschtomaten: 'tomate',
  paprika: 'gemuesepaprika', brokkoli: 'broccoli', broccoli: 'broccoli', karfiol: 'blumenkohl', fisolen: 'bohne gruen', kukuruz: 'zuckermais', mais: 'zuckermais', vogerlsalat: 'feldsalat',
  marille: 'aprikose', marillen: 'aprikose', ribisel: 'johannisbeere', zwetschke: 'pflaume', zwetschken: 'pflaume', heidelbeeren: 'heidelbeere', topfen: 'quark',
  schlagobers: 'schlagsahne', obers: 'sahne', rahm: 'sahne', sauerrahm: 'saure sahne', semmel: 'broetchen', weckerl: 'broetchen',
  faschiertes: 'hackfleisch', faschierte: 'hackfleisch', palatschinken: 'pfannkuchen', eierschwammerl: 'pfifferling', schwammerl: 'pilze',
  kren: 'meerrettich', karotten: 'karotte', moehre: 'karotte', moehren: 'karotte', 
  salatgurke: 'gurke', gurken: 'gurke', zwiebeln: 'zwiebel', bananen: 'banane', aepfel: 'apfel', erdbeeren: 'erdbeere', himbeeren: 'himbeere',
  champignons: 'champignon', linsen: 'linse', kichererbsen: 'kichererbse', erbsen: 'erbse', bohnen: 'bohne',
  sosse: 'sauce', tomatensosse: 'tomatensauce', bratensosse: 'bratensauce', lachsfilet: 'lachs', 
  rindfleisch: 'rind', schweinefleisch: 'schwein', rindersteak: 'rind', steak: 'rind', haferflocken: 'hafer flocken', 
  naturwalnuesse: 'walnuss', mandeln: 'mandel', haselnuesse: 'haselnuss', cashews: 'cashewkern',
};
// Alltagsname -> genau dieser BLS-Eintrag (Name im BLS); wird beim Vorschlag bevorzugt
export const DIREKT = {
  milch: 'Vollmilch frisch, 3,5 % Fett, pasteurisiert', vollmilch: 'Vollmilch frisch, 3,5 % Fett, pasteurisiert', kuhmilch: 'Vollmilch frisch, 3,5 % Fett, pasteurisiert',
  'fettarme milch': 'Milch fettarm, frisch, 1,5 % Fett, pasteurisiert',
  joghurt: 'Joghurt mild, mind. 3,5 % Fett', naturjoghurt: 'Joghurt mild, mind. 3,5 % Fett', 'griechischer joghurt': 'Sahnejoghurt mind. 10 % Fett',
  topfen: 'Speisequark Halbfettstufe, 20 % Fett i. Tr.', quark: 'Speisequark Halbfettstufe, 20 % Fett i. Tr.', skyr: 'Skyr, Frischkäse < 10 % Fett i. Tr.',
  schlagobers: 'Schlagsahne mind. 36 % Fett', schlagsahne: 'Schlagsahne mind. 30 % Fett', sahne: 'Schlagsahne mind. 30 % Fett', obers: 'Schlagsahne mind. 36 % Fett',
  sauerrahm: 'Sauerrahm/Saure Sahne, mind. 10 % Fett', 'saure sahne': 'Sauerrahm/Saure Sahne, mind. 10 % Fett', schmand: 'Sauerrahm/Schmand, mind. 20 % Fett',
  'creme fraiche': 'Sauerrahm/Creme fraiche, 30 % Fett', frischkaese: 'Frischkäsezubereitung Natur, mind. 60 % Fett i. Tr.',
  butter: 'Süßrahmbutter', kaese: 'Schnittkäse mind. 45 % Fett i. Tr.', schnittkaese: 'Schnittkäse mind. 45 % Fett i. Tr.', gouda: 'Gouda 48 % Fett i. Tr.', emmentaler: 'Emmentaler mind. 45 % Fett i. Tr.',
  mozzarella: 'Mozzarella mind. 45 % Fett i. Tr.', semmel: 'Weizenbrötchen', broetchen: 'Weizenbrötchen', weckerl: 'Weizenbrötchen', weissbrot: 'Weizenbrot/Weißbrot', brot: 'Weizenbrot/Weißbrot', toast: 'Weizentoastbrot/Buttertoastbrot', toastbrot: 'Weizentoastbrot/Buttertoastbrot',
  zwiebel: 'Speisezwiebel roh', zwiebeln: 'Speisezwiebel roh', walnuss: 'Walnuss', walnuesse: 'Walnuss', mandeln: 'Mandel süß', cashews: 'Cashewkern', cashewkerne: 'Cashewkern',
  steak: 'Rindersteak gegrillt', rindersteak: 'Rindersteak gegrillt', faschiertes: 'Rind Hackfleisch, gegrillt', hackfleisch: 'Rind Hackfleisch, gegrillt', rinderhackfleisch: 'Rind Hackfleisch, gegrillt',
  schinken: 'Schwein Kochschinken, Kochpökelware', kochschinken: 'Schwein Kochschinken, Kochpökelware', speck: 'Schwein Bauchspeck, Rohpökelware, geräuchert', bacon: 'Schwein Frühstücksspeck, Rohpökelware, geräuchert, gebraten ohne Fett (Pfanne)',
  palatschinken: 'Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 3,5 % Fett, gebraten', pfannkuchen: 'Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 3,5 % Fett, gebraten',
  frankfurter: 'Frankfurter Würstchen/Schinkenwürstchen', bier: 'Pilsner Bier', wasser: 'Trinkwasser', kaffee: 'Kaffee (Getränk)', salat: 'Kopfsalat roh', 'gruener salat': 'Kopfsalat roh', blattsalat: 'Kopfsalat roh',
  fisolen: 'Bohne grün, gekocht', 'gruene bohnen': 'Bohne grün, gekocht', oel: 'Sonnenblumenöl', pflanzenoel: 'Sonnenblumenöl', mayonnaise: 'Mayonnaise (Fertigprodukt)', ketchup: 'Tomatenketchup',
  tomatensauce: 'Tomatensauce italienische Art', pesto: 'Pesto verde', couscous: 'Couscous (Hartweizen) gekocht', bulgur: 'Bulgur (Hartweizen) gekocht', tomaten: 'Tomate roh', tomate: 'Tomate roh', paradeiser: 'Tomate roh',
  schweineschnitzel: 'Schweineschnitzel paniert, gebraten',
};
// Zubereitung: zählt wenig für die Namenssuche
const ZUSTAND = new Set(['roh', 'gekocht', 'gegart', 'gebraten', 'gebacken', 'gegrillt', 'geduenstet', 'gedaempft', 'frittiert', 'geschmort', 'frisch', 'getrocknet', 'paniert', 'zubereitet']);
const FUELL = new Set(['mit', 'und', 'ohne', 'in', 'aus', 'im', 'vom', 'von', 'der', 'die', 'das', 'oder', 'ca', 'etwas', 'zum', 'g', 'mind', 'i', 'tr', 'bzw', 'auf', 'nach', 'art', 'klein', 'gross', 'kleine', 'grosse', 'stueck', 'portion', 'scheibe', 'scheiben']);
// Hauptgruppen, die man üblicherweise gegart isst (Getreide, Teigwaren, Kartoffeln, Hülsenfrüchte, Fleisch, Fisch)
const GEGART = new Set(['C', 'E', 'K', 'H', 'T', 'U', 'V', 'W']);

const worte = s => schluessel(s).split(' ').filter(w => w && !FUELL.has(w));
function anfrage(text) {
  const roh = worte(text), aus = [];
  for (const w of roh) for (const x of (SYNONYME[w] || w).split(' ')) if (!aus.includes(x)) aus.push(x);
  return aus;
}

function trifft(q, t) { // Ähnlichkeit zweier Wörter, 0..1
  if (q === t) return 1;
  const k = Math.min(q.length, t.length), l = Math.max(q.length, t.length);
  if (k < 3) return 0;
  if (l - k <= 2 && k >= 4 && (q.startsWith(t) || t.startsWith(q))) return 0.92; // Mehrzahl
  if (t.startsWith(q)) return 0.55;
  if (k >= 4 && t.endsWith(q)) return 0.6;  // Suche „reis“ in „vollkornreis“
  if (k >= 4 && q.endsWith(t)) return 0.65; // „basmatireis“ findet „reis“
  if (k >= 5 && q.startsWith(t)) return 0.45;
  if (k >= 5 && t.includes(q)) return 0.35;
  return 0;
}

export class Suche {
  constructor(liste) { // [{code,name,kcal,...}]
    this.liste = liste.map(l => ({ l, w: worte(l.name), voll: schluessel(l.name) }));
  }

  /** Treffer nach Güte. kcal100 (aus dem Foto) hilft, roh und gegart zu unterscheiden. */
  finde(text, { kcal100 = null, max = 30 } = {}) {
    const q = anfrage(text);
    if (!q.length) return [];
    const original = schluessel(text), direkt = DIREKT[original], willRoh = q.includes('roh');
    const kern = q.filter(w => !ZUSTAND.has(w));
    const gew = q.map(w => (ZUSTAND.has(w) ? 0.3 : w === kern[0] ? 1 : 0.8));
    const gesamt = gew.reduce((a, b) => a + b, 0);
    const aus = [];
    for (const e of this.liste) {
      let s = 0, haupt = 0;
      const benutzt = new Set();
      for (let i = 0; i < q.length; i++) {
        let best = 0, wo = -1;
        for (let j = 0; j < e.w.length; j++) {
          const v = trifft(q[i], e.w[j]) * (j === 0 ? 1 : 0.93);
          if (v > best) { best = v; wo = j; }
        }
        if (wo >= 0) benutzt.add(wo);
        if (!ZUSTAND.has(q[i])) haupt = Math.max(haupt, best);
        s += best * gew[i];
      }
      if (((kern.length && haupt === 0) || !s) && direkt !== e.l.name) continue;
      let p = s / gesamt;
      const rest = e.w.filter((w, j) => !benutzt.has(j) && !ZUSTAND.has(w) && w !== 'fett' && !/^\d+$/.test(w)).length;
      p -= Math.min(0.24, rest * 0.06);
      if (e.voll === original) p += 0.3;
      if (direkt === e.l.name) p += 1.5;
      const roh = e.w.includes('roh');
      if (!willRoh && roh && GEGART.has(e.l.code[0])) p -= 0.12;
      if (!willRoh && e.w.some(w => w === 'getrocknet' || w === 'pulver') && !q.includes('getrocknet') && !q.includes('pulver')) p -= 0.15;
      if (kcal100 != null && e.l.kcal != null) p -= Math.min(0.25, 0.18 * Math.abs(Math.log((kcal100 + 15) / (e.l.kcal + 15))));
      aus.push({ l: e.l, p });
    }
    aus.sort((a, b) => b.p - a.p || a.l.name.length - b.l.name.length);
    return aus.slice(0, max);
  }

  /** Bester Vorschlag oder null, wenn nichts wirklich passt. */
  vorschlag(text, kcal100 = null) {
    const t = this.finde(text, { kcal100, max: 1 })[0];
    return t && t.p >= 0.55 ? t.l : null;
  }
}
