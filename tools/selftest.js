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
// capture USB (USBPcap) : un dump 0x4C decoupe en paquets USB-MIDI de 4 octets, entrecoupe d'horloge (F8) et d'un autre appareil
const P = require('../renderer/capture.js');
function usbMidi(msg, cable) { const o = []; for (let i = 0; i < msg.length; i += 3) { const c = msg.slice(i, i + 3), last = i + 3 >= msg.length; const cin = !last ? 4 : [0, 5, 6, 7][c.length]; o.push((cable << 4) | cin, ...c, ...Array(3 - c.length).fill(0)); } return o; }
function urb(dev, ep, payload) { const h = Buffer.alloc(27); h.writeUInt16LE(27, 0); h.writeUInt16LE(1, 17); h.writeUInt16LE(dev, 19); h[21] = ep; h[22] = 3; h.writeUInt32LE(payload.length, 23); return Buffer.concat([h, Buffer.from(payload)]); }
const blk = (type, body) => { const pad = (4 - body.length % 4) % 4, len = 12 + body.length + pad, b = Buffer.alloc(len); b.writeUInt32LE(type, 0); b.writeUInt32LE(len, 4); body.copy(b, 8); b.writeUInt32LE(len, len - 4); return b; };
const epb = data => { const h = Buffer.alloc(20); h.writeUInt32LE(data.length, 12); h.writeUInt32LE(data.length, 16); return blk(6, Buffer.concat([h, data])); };
const syx = Uint8Array.from(C.buildProgram(d, 42, 0)), stream = usbMidi(Array.from(syx), 1), urbs = [];
for (let i = 0; i < stream.length; i += 64) urbs.push(urb(30, 0x82, stream.slice(i, i + 64)), urb(30, 0x82, [0x1F, 0xF8, 0, 0]), urb(9, 0x84, [0x14, 0xF0, 0x42, 0x30]));
const shb = blk(0x0A0D0D0A, Buffer.from([0x4D, 0x3C, 0x2B, 0x1A, 1, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255]));
const idb = blk(1, Buffer.from([249, 0, 0, 0, 0, 0, 0, 0]));
const ng = Buffer.concat([shb, idb, ...urbs.map(epb)]);
ok(P.isCapture(ng), 'pcapng reconnu');
const cap = P.sysex(ng).map(m => C.classify(m.data)).filter(Boolean);
ok(cap.length === 1 && cap[0].n === 42 && Buffer.compare(Buffer.from(cap[0].data), Buffer.from(d)) === 0, 'pcapng : programme 42 extrait intact');
const gh = Buffer.alloc(24); gh.writeUInt32LE(0xA1B2C3D4, 0); gh.writeUInt32LE(249, 20);
const pc = Buffer.concat([gh, ...urbs.map(u => { const r = Buffer.alloc(16); r.writeUInt32LE(u.length, 8); r.writeUInt32LE(u.length, 12); return Buffer.concat([r, u]); })]);
const cap2 = P.sysex(pc).map(m => C.classify(m.data)).filter(Boolean);
ok(cap2.length === 1 && cap2[0].n === 42, 'pcap classique : programme 42 extrait');
ok(!P.isCapture(Uint8Array.from(syx)) && P.sysex(Uint8Array.from(syx)).length === 0, 'un .syx n\'est pas une capture');
console.log(C.PARAMS.length, 'parametres,', bad, 'anomalies'); process.exit(bad ? 1 : 0);
