'use strict';
/* Construit max-device/MinilogueXD_LiteControler_<version>.amxd a partir du device de l'utilisateur (max-device/base/Minilogue_XD_Performer_base.amxd) :
   la mise en forme et le câblage existants sont conserves ; on ajoute seulement un module v8 d'initialisation des controles depuis le JSON de l'editeur
   (Program Change -> lecture du programme -> « set » sur les potards / onglets / boutons existants) et un commentaire (programme + date du dump).
   Usage : node tools/build_device.js [version]   (defaut : v1) */
const fs = require('fs'), path = require('path');
global.window = global; const R = p => path.join(__dirname, '..', 'renderer', p);
require(R('params.js')); const C = require(R('codec.js')); const XD = global.XD;
const VERSION = process.argv[2] || 'v1';
const BASE = path.join(__dirname, '..', 'max-device', 'base', 'Minilogue_XD_Performer_base.amxd');
const OUT = path.join(__dirname, '..', 'max-device', `MinilogueXD_LiteControler_${VERSION}.amxd`);

// cc -> [nom d'objet du Performer, classe]. Releve du device : un seul objet par CC. Exclus (semantique des valeurs de CC non validee, cf. README) :
// 52 Voice Mode, 88/96 Mod FX type et sous-type, 89 Delay type, 90 Reverb type, 103 Multi sous-type.
const MAP = { 5: ['vco1_pitch[2]', 'dial'], 16: ['amp_eg_attack', 'dial'], 17: ['amp_eg_decay', 'dial'], 18: ['amp_eg_sustain', 'dial'], 19: ['amp_eg_release', 'dial'], 20: ['eg_attack', 'dial'], 21: ['eg_decay', 'dial'], 22: ['eg_sustain', 'dial'], 23: ['live.tab[8]', 'tab'], 24: ['lfo_rate', 'dial'], 26: ['live.dial[2]', 'dial'], 27: ['vco1_pitch[3]', 'dial'], 28: ['amp_eg_sustain[1]', 'dial'], 29: ['amp_eg_release[1]', 'dial'], 33: ['mixer_noise', 'dial'], 34: ['vco2_pitch[1]', 'dial'], 35: ['vco2_pitch', 'dial'], 36: ['vco2_shape[1]', 'dial'], 37: ['vco2_shape', 'dial'], 39: ['mixer_vco1', 'dial'], 40: ['mixer_vco2', 'dial'], 41: ['cross_mod_depth', 'dial'], 43: ['filter_cutoff', 'dial'], 44: ['filter_resonance', 'dial'], 48: ['live.tab[9]', 'tab'], 49: ['live.tab[10]', 'tab'], 50: ['live.tab[1]', 'tab'], 51: ['live.tab[2]', 'tab'], 53: ['live.tab', 'tab'], 54: ['multi_shape', 'dial'], 56: ['live.tab[7]', 'tab'], 57: ['live.tab[5]', 'tab'], 58: ['live.tab[6]', 'tab'], 80: ['live.text[1]', 'text'], 81: ['live.text', 'text'], 83: ['live.tab[3]', 'tab'], 84: ['live.tab[4]', 'tab'], 92: ['live.text[2]', 'text'], 93: ['live.text[3]', 'text'], 94: ['live.text[4]', 'text'], 105: ['amp_eg_sustain[3]', 'dial'], 106: ['amp_eg_release[3]', 'dial'], 107: ['amp_eg_decay[3]', 'dial'], 108: ['amp_eg_sustain[2]', 'dial'], 109: ['amp_eg_release[2]', 'dial'], 110: ['amp_eg_decay[2]', 'dial'] };
const CCS = {};
for (const cc of Object.keys(MAP)) {
  const p = C.byCC[cc]; if (!p) throw new Error('CC sans parametre : ' + cc);
  const r = { t: p.k === 'e' ? 'e' : p.k, o: [], s: 1, w: -1, wb: 0, b: p.bias || 0, N: 0 };
  if (p.sw) { r.o = p.sw.br.map(b => XD.F[b.f].o); r.s = XD.F[p.sw.br[0].f].s; r.w = XD.F[p.sw.on].o; r.wb = p.sw.bias || 0; }
  else { r.o = [XD.F[p.f].o]; r.s = XD.F[p.f].s; }
  if (p.k === 'e') r.N = p.hi - p.lo + 1;
  CCS[cc] = r;
}
const MAPJ = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, v]));

// ---- lecture du device de base
const buf = fs.readFileSync(BASE);
if (buf.toString('latin1', 0, 4) !== 'ampf' || buf.toString('latin1', 8, 12) !== 'mmmm') throw new Error('en-tete');
let pos = 12, pre = null, ptch = null;
while (pos < buf.length) { const t = buf.toString('latin1', pos, pos + 4), n = buf.readUInt32LE(pos + 4); if (t === 'ptch') { ptch = buf.slice(pos + 8, pos + 8 + n); pre = buf.slice(0, pos); break; } pos += 8 + n; }
const root = JSON.parse(ptch.toString('utf-8').replace(/\0+$/, '')), P = root.patcher;
const byVar = {}; for (const b of P.boxes) if (b.box.varname) byVar[b.box.varname] = b.box;
for (const [cc, [name, cls]] of Object.entries(MAP)) { const b = byVar[name]; if (!b || b.maxclass !== 'live.' + cls) throw new Error(`CC ${cc} : objet ${name} (${cls}) introuvable`); }
const mid = P.boxes.find(b => b.box.maxclass === 'newobj' && b.box.text === 'midiin').box;
const ids = P.boxes.map(b => +b.box.id.replace('obj-', '')).filter(Number.isFinite); let nid = Math.max(...ids) + 1; const newId = () => 'obj-' + (nid++);

// ---- ajout : v8 + loadbang + commentaire (programme / date)
const code = fs.readFileSync(path.join(__dirname, 'max_device.tpl.js'), 'utf-8').replace('__MAP__', JSON.stringify(MAPJ)).replace('__CCS__', JSON.stringify(CCS)).replace('__BUILD__', 'build ' + new Date().toISOString().slice(5, 16).replace('T', ' '));
new Function('inlets', 'outlets', 'outlet', 'Dict', 'Task', code.replace(/^inlets = 1;\noutlets = 1;/m, ''));
const vm = newId(), lb = newId(), cm = newId();
P.boxes.push({ box: { id: vm, maxclass: 'v8.codebox', filename: '', numinlets: 1, numoutlets: 1, outlettype: [''], fontname: 'Arial Bold', fontsize: 10, patching_rect: [1000, 600, 420, 130], code } });
P.boxes.push({ box: { id: lb, maxclass: 'newobj', text: 'loadbang', numinlets: 1, numoutlets: 1, outlettype: ['bang'], fontname: 'Arial Bold', fontsize: 10, patching_rect: [1000, 560, 60, 20] } });
P.boxes.push({ box: { id: cm, maxclass: 'comment', varname: 'dumpinfo', numinlets: 1, numoutlets: 0, fontname: 'Arial', fontsize: 8, text: 'Données dumpées : —', textcolor: [1, 0.85, 0.5, 1], patching_rect: [1000, 740, 120, 30], presentation: 1, presentation_rect: [5, 130, 90, 34] } });
const link = (s, so, d, di) => P.lines.push({ patchline: { destination: [d, di], source: [s, so] } });
link(mid.id, 0, vm, 0); link(lb, 0, vm, 0); link(vm, 0, cm, 0);

const json = Buffer.from(JSON.stringify(root, null, '\t').replace(/\n/g, '\r\n') + '\0', 'utf-8');
const len = Buffer.alloc(4); len.writeUInt32LE(json.length); fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([pre, Buffer.from('ptch', 'latin1'), len, json]));
console.log(`${Object.keys(MAP).length} controles initialises -> ${OUT} (${Math.round(fs.statSync(OUT).size / 1024)} Ko)`);
