'use strict';
/* Verification hors Max : le device genere = device de base + module v8 (rien d'autre n'est modifie), et le module initialise bien les controles
   existants depuis le JSON de l'editeur (valeurs identiques a celles que l'editeur affiche). Usage : node tools/test_max_device.js max-device/MinilogueXD_LiteControler_v1.amxd */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
global.window = global; const R = p => path.join(__dirname, '..', 'renderer', p);
require(R('params.js')); const C = require(R('codec.js'));
let bad = 0; const ko = m => { bad++; console.log('KO  ' + m); }, ok = m => console.log('ok  ' + m);
const readPatcher = f => { const b = fs.readFileSync(f); let pos = 12; while (pos < b.length) { const t = b.toString('latin1', pos, pos + 4), n = b.readUInt32LE(pos + 4); if (t === 'ptch') { if (pos + 8 + n !== b.length) ko('longueur ptch'); return JSON.parse(b.toString('utf-8', pos + 8, pos + 8 + n).replace(/\0+$/, '')).patcher; } pos += 8 + n; } };
const base = readPatcher(path.join(__dirname, '..', 'max-device', 'base', 'Minilogue_XD_Performer_base.amxd')), out = readPatcher(process.argv[2]);
// 1) rien du device d'origine n'est modifie
const added = out.boxes.length - base.boxes.length; added === 3 ? ok('3 objets ajoutes (v8, loadbang, commentaire)') : ko('objets ajoutes : ' + added);
try { base.boxes.forEach((b, i) => assert.deepStrictEqual(out.boxes[i], b)); ok(`${base.boxes.length} objets d'origine strictement inchanges`); } catch (e) { ko('objet d\'origine modifie'); }
try { base.lines.forEach((l, i) => assert.deepStrictEqual(out.lines[i], l)); ok(`${base.lines.length} liaisons d'origine inchangees (+${out.lines.length - base.lines.length})`); } catch (e) { ko('liaison modifiee'); }
const box = out.boxes.map(b => b.box), v8 = box.find(b => b.maxclass === 'v8.codebox'), byVar = Object.fromEntries(box.filter(b => b.varname).map(b => [b.varname, b]));
// 2) simulation du module v8
const ctx = { out: [], sets: {} };
const sandbox = {
  outlet: (n, ...a) => ctx.out.push([n, ...a]),
  Dict: function () { this.root = null; this.import_json = () => { if (!sandbox.__json) throw new Error('absent'); this.root = sandbox.__json; };
    const nav = k => k.split('::').reduce((o, x) => (o === undefined || o === null ? undefined : o[x]), this.root);
    this.get = k => { const v = nav(k); if (v === undefined) throw new Error('cle'); return v; }; this.getkeys = k => { const v = nav(k); return v === undefined ? null : Object.keys(v); }; },
  Task: function (f, s) { this.schedule = () => f.call(s); }, Math, Array, String, Number, isNaN, parseInt, Object, Date,
  patcher: { getnamed: n => byVar[n] ? { message: (m, v) => { if (m !== 'set') ko('message autre que set : ' + m); ctx.sets[n] = v; } } : null }
};
vm.createContext(sandbox); sandbox.this = sandbox; vm.runInContext(v8.code, sandbox); vm.runInContext('this.patcher = patcher;', sandbox);
const MAP = vm.runInContext('MAP', sandbox), call = (f, ...a) => vm.runInContext(f, sandbox)(...a);
// programme fictif varie
const d = new Uint8Array(1024); d.set([0x50, 0x52, 0x4F, 0x47]); C.setName(d, 'Test Lead'); let seed = 9; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const p of C.PARAMS) { const l = C.loc(p, d); C.write(p, d, Math.round(l.lo + rnd() * (l.hi - l.lo)), d); }
C.write(C.byId['multi-type'], d, 1); C.write(C.byId['multi-shape'], d, 700, d);
sandbox.__json = { lastDump: '2026-12-02T17:49:28.000Z', patches: { '207': C.toObj(d) } };
call('loadbang'); call('msg_int', 0xB0); call('msg_int', 32); call('msg_int', 2); call('msg_int', 0xC0); call('msg_int', 7);     // Bank Select 2 + PC 7 -> programme 208
const lab = ctx.out.filter(o => o[0] === 0).map(o => o[2]).pop(); /^208 {2}Test Lead\nDonnées dumpées au 0?2\/12\/26$/.test(lab || '') ? ok('commentaire : ' + JSON.stringify(lab)) : ko('commentaire : ' + JSON.stringify(lab));
let n = 0; for (const [cc, [name, cls]] of Object.entries(MAP)) {
  const p = C.byCC[cc]; let exp = C.read(p, d); if (p.k === 'k') exp = Math.round(exp * 127 / 1023);
  const got = ctx.sets[name]; if (got !== exp) ko(`CC ${cc} ${p.id} (${name}) : ${got} != ${exp}`); else n++;
  const cl = byVar[name].maxclass; if (cl !== 'live.' + cls) ko(`classe ${name}`);
  if (cls === 'tab' && (exp < 0 || exp > p.hi)) ko('index onglet hors borne ' + name);
}
n === Object.keys(MAP).length ? ok(`${n} controles du Performer initialises = valeurs de l'editeur`) : ko('initialisation');
// controles non initialises (volontairement) : types / sous-types
const skipped = Object.values(byVar).filter(b => /^live\.(dial|tab|text)$/.test(b.maxclass) && b.presentation && !(b.varname in ctx.sets)).map(b => (b.saved_attribute_attributes && b.saved_attribute_attributes.valueof.parameter_longname) || b.varname);
console.log('--  non initialises :', skipped.join(', '));
// programme absent du JSON : aucun set supplementaire, libelle explicite
ctx.sets = {}; ctx.out.length = 0; call('handle', 0xC0, 99, 0); (Object.keys(ctx.sets).length === 0 && /absent du JSON/.test(ctx.out.pop()[2])) ? ok('programme absent : rien n\'est modifie') : ko('programme absent');
// JSON introuvable
sandbox.__json = null; ctx.out.length = 0; call('load'); /introuvable/.test(ctx.out.pop()[2]) ? ok('JSON introuvable signale') : ko('JSON introuvable');
console.log(bad ? `\n${bad} ANOMALIE(S)` : '\nTOUT OK'); process.exit(bad ? 1 : 0);
