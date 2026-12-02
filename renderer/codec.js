'use strict';
/* Codec Minilogue XD : programme 1024 octets (8 bits) <-> SysEx Korg (7 bits), lecture/ecriture en place des parametres,
   messages CC. Un programme non modifie est reexporte octet pour octet (seuls les octets des parametres touches changent). */
(function (root) {
  const { F, PARAMS, PROG_LEN } = root.XD;
  const byId = Object.fromEntries(PARAMS.map(p => [p.id, p]));
  const byCC = {}; for (const p of PARAMS) if (p.cc !== undefined) byCC[p.cc] = p;
  const NAME_OFF = F['PROGRAM NAME'].o, NAME_LEN = F['PROGRAM NAME'].s;

  // ---- 8 bits <-> 7 bits : groupes de 7 octets -> 8 (octet 0 = bits de poids fort des 7 suivants)
  function enc8to7(src) {
    const out = [];
    for (let i = 0; i < src.length; i += 7) {
      const n = Math.min(7, src.length - i); let hi = 0;
      for (let j = 0; j < n; j++) if (src[i + j] & 0x80) hi |= 1 << j;
      out.push(hi); for (let j = 0; j < n; j++) out.push(src[i + j] & 0x7F);
    }
    return out;
  }
  function dec7to8(src) {
    const out = []; let hi = 0;
    for (let i = 0; i < src.length; i++) {
      const pos = i % 8;
      if (!pos) hi = src[i]; else out.push(src[i] | (((hi >> (pos - 1)) & 1) << 7));
    }
    return Uint8Array.from(out);
  }

  // ---- SysEx : F0 42 3g 00 01 51 <fonction> ...
  const head = ch => [0xF0, 0x42, 0x30 | (ch & 15), 0x00, 0x01, 0x51];
  const requestCurrent = ch => [...head(ch), 0x10, 0xF7];
  const requestProgram = (n, ch) => [...head(ch), 0x1C, n & 0x7F, (n >> 7) & 0x03, 0xF7];
  const buildCurrent = (d, ch) => [...head(ch), 0x40, ...enc8to7(d), 0xF7];
  const buildProgram = (d, n, ch) => [...head(ch), 0x4C, n & 0x7F, (n >> 7) & 0x03, ...enc8to7(d), 0xF7];
  function splitSyx(bytes) {
    const out = []; let i = 0;
    while (i < bytes.length) {
      if (bytes[i] === 0xF0) { let j = i + 1; while (j < bytes.length && bytes[j] !== 0xF7) j++; if (j < bytes.length) out.push(Uint8Array.from(bytes.slice(i, j + 1))); i = j + 1; } else i++;
    }
    return out;
  }
  const isProg = d => d.length === PROG_LEN && d[0] === 0x50 && d[1] === 0x52 && d[2] === 0x4F && d[3] === 0x47;   // « PROG »
  // -> {kind:'current', data} | {kind:'prog', n, data} | null
  function classify(m) {
    if (m.length < 12 || m[0] !== 0xF0 || m[1] !== 0x42 || (m[2] & 0xF0) !== 0x30 || m[3] !== 0 || m[4] !== 1 || m[5] !== 0x51 || m[m.length - 1] !== 0xF7) return null;
    if (m[6] === 0x40) { const data = dec7to8(Array.from(m.slice(7, m.length - 1))); return isProg(data) ? { kind: 'current', data } : null; }
    if (m[6] === 0x4C) { const data = dec7to8(Array.from(m.slice(9, m.length - 1))); return isProg(data) ? { kind: 'prog', n: m[7] | (m[8] << 7), data } : null; }
    return null;
  }

  // ---- noms
  function nameOf(d) { let s = ''; for (let i = 0; i < NAME_LEN; i++) { const c = d[NAME_OFF + i]; s += (c >= 32 && c < 127) ? String.fromCharCode(c) : ' '; } return s.replace(/\s+$/, ''); }
  function setName(d, name) { for (let i = 0; i < NAME_LEN; i++) { const c = name.charCodeAt(i); d[NAME_OFF + i] = (i < name.length && c >= 32 && c < 127) ? c : 32; } }

  // ---- parametres : un parametre « sw » designe, selon la valeur d'un autre champ, l'un de ses champs (+ ses libelles)
  const rd = (f, d) => f.s === 2 ? d[f.o] | (d[f.o + 1] << 8) : d[f.o];
  function loc(p, d) {
    if (!p.sw) return { f: F[p.f], lab: p.lab || null, bias: p.bias || 0, lo: p.lo, hi: p.hi };
    const sel = rd(F[p.sw.on], d) - (p.sw.bias || 0), b = p.sw.br[Math.max(0, Math.min(p.sw.br.length - 1, sel))];
    return { f: F[b.f], lab: b.lab || null, bias: 0, lo: 0, hi: b.lab ? b.lab.length - 1 : p.hi };
  }
  function read(p, d) { const l = loc(p, d); return rd(l.f, d) - l.bias; }
  function write(p, d, v) {
    const l = loc(p, d); v = clamp(p, v, d) + l.bias; const f = l.f, a = d[f.o], b = f.s === 2 ? d[f.o + 1] : 0;
    d[f.o] = v & 0xFF; if (f.s === 2) d[f.o + 1] = (v >> 8) & 0xFF;
    return a !== d[f.o] || (f.s === 2 && b !== d[f.o + 1]);
  }
  function clamp(p, v, d) { const l = d ? loc(p, d) : p; v = Math.round(v); return v < l.lo ? l.lo : v > l.hi ? l.hi : v; }
  function labelsOf(p, d) { return loc(p, d).lab; }

  // affichage
  function pitchCents(v) {
    if (v < 4) return -1200; if (v < 356) return Math.round((v - 356) * 944 / 352 - 256); if (v < 476) return (v - 476) * 2 - 16; if (v < 492) return v - 492;
    if (v < 532) return 0; if (v < 548) return v - 532; if (v < 668) return (v - 548) * 2 + 16; if (v < 1020) return Math.round((v - 668) * 944 / 352 + 256); return 1200;
  }
  function egInt(v) {
    if (v < 11) return -100; if (v < 492) return -Math.round(Math.pow(492 - v, 2) * 4641 * 100 / 1073741824); if (v < 532) return 0;
    if (v < 1013) return Math.round(Math.pow(v - 532, 2) * 4641 * 100 / 1073741824); return 100;
  }
  function labelOf(p, v, d) {
    if (p.fmt === 'cents') { const c = pitchCents(v); return (c > 0 ? '+' : '') + c + ' c'; }
    if (p.fmt === 'egint') { const c = egInt(v); return (c > 0 ? '+' : '') + c + ' %'; }
    const lab = d ? labelsOf(p, d) : p.lab; const lo = d ? loc(p, d).lo : p.lo;
    return lab ? (lab[v - lo] !== undefined ? lab[v - lo] : String(v)) : String(v);
  }

  // ---- messages CC (valeur 7 bits)
  const nVals = (p, d) => { const l = loc(p, d); return l.hi - l.lo + 1; };
  function ccValue(p, v, d) {
    if (p.k === 'k') return Math.max(0, Math.min(127, Math.round(v * 127 / 1023)));
    if (p.k === 'n') return Math.max(0, Math.min(127, v));
    const N = nVals(p, d); if (N <= 2) return v ? 127 : 0;
    return Math.min(127, Math.floor((v + 0.5) * 128 / N));     // centre de la zone (zones egales sur 0..127)
  }
  function fromCC(p, cc, d) {
    if (p.k === 'k') return Math.round(cc * 1023 / 127);
    if (p.k === 'n') return cc;
    const N = nVals(p, d); if (N <= 2) return cc >= 64 ? 1 : 0;
    return Math.min(N - 1, Math.floor(cc * N / 128));
  }
  function messages(p, v, ch, d) { if (p.cc === undefined) return []; return [[0xB0 | (ch || 0), p.cc, ccValue(p, v, d)]]; }

  // ---- JSON lisible
  const toObj = d => ({ name: nameOf(d), hex: Array.from(d, b => b.toString(16).padStart(2, '0')).join('') });
  const fromObj = o => Uint8Array.from(o.hex.match(/../g).map(h => parseInt(h, 16)));

  root.Codec = { PARAMS, byId, byCC, F, PROG_LEN, enc8to7, dec7to8, head, requestCurrent, requestProgram, buildCurrent, buildProgram, splitSyx, classify, isProg,
    nameOf, setName, loc, read, write, clamp, labelsOf, labelOf, pitchCents, egInt, ccValue, fromCC, messages, toObj, fromObj };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Codec;
})(typeof window !== 'undefined' ? window : globalThis);
