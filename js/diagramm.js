const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attr, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attr) e.setAttribute(k, attr[k]);
  if (text != null) e.textContent = text;
  return e;
};
export function achse(max) { // runde Schritte, höchstens 5 Linien
  if (!(max > 0)) return { oben: 1, schritt: 1 };
  const z = 10 ** Math.floor(Math.log10(max / 4));
  const schritt = [1, 2, 2.5, 5, 10].map(m => m * z).find(x => max / x <= 4.0001);
  return { schritt, oben: Math.ceil(max / schritt - 1e-9) * schritt };
}
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Balken je Tag. tage: [{tag,w,vollstaendig,text,titel}], schnitt: Zahl|null */
export function wochenDiagramm({ tage, schnitt, schnittText, gewaehlt, beschreibung, waehle }) {
  const B = 340, H = 210, L = 42, R = 6, O = 22, U = 26, h = H - O - U, slot = (B - L - R) / 7;
  const { oben, schritt } = achse(Math.max(0, ...tage.map(t => t.w || 0)));
  const y = v => O + h - v / oben * h;
  const svg = s('svg', { viewBox: `0 0 ${B} ${H}`, role: 'group', 'aria-label': beschreibung });
  const defs = s('defs', {}), m = s('pattern', { id: 'offen', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  m.append(s('rect', { width: 7, height: 7, class: 'muster-grund' }), s('line', { x1: 0, y1: 0, x2: 0, y2: 7, class: 'muster-linie' }));
  defs.append(m); svg.append(defs);
  tage.forEach((t, i) => { if (t.tag === gewaehlt) svg.append(s('rect', { x: L + i * slot, y: O - 6, width: slot, height: h + U + 4, rx: 6, class: 'gewaehlt' })); });
  for (let v = 0; v <= oben + schritt / 2; v += schritt) {
    svg.append(s('line', { x1: L, x2: B - R, y1: y(v), y2: y(v), class: 'gitter' }));
    svg.append(s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, v.toLocaleString('de-DE', { maximumFractionDigits: 3 })));
  }
  tage.forEach((t, i) => {
    const mitte = L + (i + 0.5) * slot, b = 22;
    svg.append(s('text', { x: mitte, y: H - 8, 'text-anchor': 'middle' }, TAGE[i]));
    if (!(t.w > 0)) return;
    const top = y(t.w), r = Math.min(4, O + h - top), x = mitte - b / 2, u = O + h;
    const d = `M${x},${u}V${top + r}Q${x},${top} ${x + r},${top}H${x + b - r}Q${x + b},${top} ${x + b},${top + r}V${u}Z`;
    svg.append(s('path', t.vollstaendig ? { d, class: 'balken' } : { d, fill: 'url(#offen)' }));
  });
  if (schnitt != null) {
    svg.append(s('line', { x1: L, x2: B - R, y1: y(schnitt), y2: y(schnitt), class: 'schnitt' }));
    svg.append(s('text', { x: B - R, y: 12, 'text-anchor': 'end', class: 'wert' }, schnittText));
  }
  tage.forEach((t, i) => {
    const f = s('rect', { x: L + i * slot, y: 0, width: slot, height: H, class: 'feld', tabindex: 0, role: 'button', 'aria-label': `${t.titel}: ${t.text}` });
    f.addEventListener('click', () => waehle(t.tag));
    f.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); waehle(t.tag); } });
    svg.append(f);
  });
  return svg;
}
