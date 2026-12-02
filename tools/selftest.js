// Verifications du codec (sans synthe) : 7/8 bits, SysEx, ecriture en place, CC aller-retour.
global.window = global; require('../renderer/params.js'); const C = require('../renderer/codec.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
// 7/8 bits sur des tailles variees
for (const n of [1, 6, 7, 8, 13, 1024]) { const a = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255); const e = C.enc8to7(a); ok(e.every(b => b < 128), 'octets 7 bits ' + n); ok(Buffer.compare(Buffer.from(C.dec7to8(e)), Buffer.from(a)) === 0, 'aller-retour ' + n); }
ok(C.enc8to7(new Uint8Array(1024)).length === 1171, 'taille du dump = 1171 octets (documentee)');
// programme factice
const d = new Uint8Array(1024); d.set([0x50, 0x52, 0x4F, 0x47]); C.setName(d, 'Test Lead'); for (let i = 16; i < 156; i++) d[i] = (i * 5) & 0x7F;
const m = C.buildCurrent(d, 0); ok(m.length === 7 + 1171 + 1, 'longueur message courant ' + m.length);
const c = C.classify(Uint8Array.from(m)); ok(c && c.kind === 'current' && Buffer.compare(Buffer.from(c.data), Buffer.from(d)) === 0, 'courant aller-retour');
const q = C.classify(Uint8Array.from(C.buildProgram(d, 321, 3))); ok(q && q.kind === 'prog' && q.n === 321, 'numero de programme 321');
ok(C.nameOf(d) === 'Test Lead', 'nom');
// ecriture en place : seuls les octets du champ changent
for (const p of C.PARAMS) {
  const e = Uint8Array.from(d); const l = C.loc(p, e);
  for (const v of [l.lo, l.hi, (l.lo + l.hi) >> 1]) {
    const before = Uint8Array.from(e); C.write(p, e, v); ok(C.read(p, e) === v, p.id + ' relecture ' + v);
    let diff = 0; for (let i = 0; i < 1024; i++) if (e[i] !== before[i]) { diff++; ok(i >= l.f.o && i < l.f.o + l.f.s, p.id + ' octet hors champ ' + i); }
  }
  // CC aller-retour : la valeur revient dans la meme zone
  if (p.cc !== undefined) for (const v of [l.lo, l.hi, (l.lo + l.hi) >> 1]) { const cc = C.ccValue(p, v, e); ok(cc >= 0 && cc <= 127, p.id + ' cc ' + cc); const b = C.fromCC(p, cc, e); if (p.k === 'k') ok(Math.abs(b - v) <= 8, p.id + ' k10 ' + v + '->' + b); else ok(b === v, p.id + ' cc aller-retour ' + v + '->' + b); }
}
// ancres verifiees (tutoriel Cycling'74)
ok(C.F['PORTAMENTO'].o === 17 && C.F['VCO 1 LEVEL'].o === 54 && C.F['MOD FX TYPE'].o === 89 && C.F['PROGRAM NAME'].o === 4, 'ancres de decalage');
// Multi Engine : le CC 54 vise le bon champ selon le type
const e = Uint8Array.from(d); C.write(C.byId['multi-type'], e, 1); C.write(C.byId['multi-shape'], e, 700); ok(e[C.F['SHAPE VPM'].o] === (700 & 255), 'multi shape -> VPM');
console.log(C.PARAMS.length, 'parametres,', bad, 'anomalies'); process.exit(bad ? 1 : 0);
