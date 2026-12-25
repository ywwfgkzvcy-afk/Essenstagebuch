// Aufruf im Projektordner:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/lauf-jsc.js
import { lauf } from './tests.js';
const r = lauf(JSON.parse(read('data/bls.json')));
for (const [ok, n] of r) if (!ok) print('FEHLER  ' + n);
print(`${r.filter(x => x[0]).length} von ${r.length} Tests bestanden`);
if (r.some(x => !x[0])) quit(1);
