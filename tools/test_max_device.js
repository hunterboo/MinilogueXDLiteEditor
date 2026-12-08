'use strict';
/* Verification hors Max du device genere : structure du .amxd + simulation du code v8 (lecture du JSON de l'editeur, aller-retour CC).
   Usage : node tools/test_max_device.js max-device/MinilogueXD_LiteControler_v1.amxd */
const fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global; const R = p => path.join(__dirname, '..', 'renderer', p);
require(R('params.js')); const C = require(R('codec.js'));
const buf = fs.readFileSync(process.argv[2]); let bad = 0; const ko = m => { bad++; console.log('KO  ' + m); }, ok = m => console.log('ok  ' + m);
if (buf.toString('latin1', 0, 4) !== 'ampf' || buf.toString('latin1', 8, 12) !== 'mmmm' || buf.toString('latin1', 12, 16) !== 'ptch') ko('en-tete'); else ok('en-tete ampf/mmmm/ptch');
const len = buf.readUInt32LE(16); if (20 + len !== buf.length) ko('longueur ptch'); else ok('longueur ptch = fin de fichier');
const pj = JSON.parse(buf.toString('utf-8', 20, 20 + len).replace(/\0$/, '')).patcher;
const v8 = pj.boxes.find(b => b.box.maxclass === 'v8.codebox').box.code;
if (pj.boxes.some(b => b.box.varname === 'btnjson')) ko('bouton JSON present');
const ctx = { out: [], sets: {} }, objs = {};
const sandbox = {
  outlet: (n, ...a) => ctx.out.push([n, ...a]),
  Dict: function () { this.root = null; this.import_json = () => { if (!sandbox.__json) throw new Error('absent'); this.root = sandbox.__json; };
    const nav = k => k.split('::').reduce((o, x) => (o === undefined || o === null ? undefined : o[x]), this.root);
    this.get = k => { const v = nav(k); if (v === undefined) throw new Error('cle'); return v; }; this.getkeys = k => { const v = nav(k); return v === undefined ? null : Object.keys(v); }; },
  Task: function (f, s) { this.schedule = () => f.call(s); }, Math, Array, String, Number, isNaN, parseInt, Object, Date,
  patcher: { getnamed: n => objs[n] || (objs[n] = { message: (m, v) => { ctx.sets[n] = v; } }) }
};
sandbox.this_ = sandbox; vm.createContext(sandbox); vm.runInContext(v8, sandbox); vm.runInContext('this.patcher = patcher;', Object.assign(sandbox, { this: sandbox }));
const call = (f, ...a) => vm.runInContext(f, sandbox)(...a), CTL = vm.runInContext('CTL', sandbox);
// programme fictif : valeurs variees dans les bornes de chaque parametre (+ types Multi / Mod FX non triviaux)
const d = new Uint8Array(1024); d.set([0x50, 0x52, 0x4F, 0x47]); C.setName(d, 'Test Lead'); let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
C.write(C.byId['multi-type'], d, 1); C.write(C.byId['mfx-type'], d, 2);
for (const p of C.PARAMS) { if (p.id === 'multi-type' || p.id === 'mfx-type') continue; const l = C.loc(p, d); C.write(p, d, Math.round(l.lo + rnd() * (l.hi - l.lo)), d); }
const key = '207';   // banque 2, PC 7
sandbox.__json = { lastDump: '2026-12-02T17:49:28.000Z', patches: { [key]: C.toObj(d) } };
call('loadbang'); call('handle', 0xB0, 32, 2); call('handle', 0xC0, 7, 0);
const lab = ctx.out.filter(o => o[0] === 4).map(o => o[2]).pop(); /^Données dumpées au 0?2\/12\/26$/.test(lab || '') ? ok('date : ' + lab) : ko('date : ' + lab);
const nm = ctx.out.filter(o => o[0] === 1).map(o => o[2]).pop(); nm === '208  Test Lead' ? ok('nom : ' + nm) : ko('nom : ' + nm);
// 1) JSON -> affichage identique a l'editeur
let n = 0; for (const c of CTL) {
  const p = C.byId[c.id]; let exp = C.read(p, d); if (c.t === 'k') exp = Math.round(exp * 127 / 1023);
  const got = ctx.sets[c.n]; if (got !== exp) ko(`JSON ${c.id} : ${got} != ${exp}`); else n++;
}
n === CTL.length ? ok(`${n}/${CTL.length} controles initialises depuis le JSON identiques a l'editeur`) : ko('controles JSON');
// 2) aller-retour CC : controle -> octets -> decodage -> meme valeur (pour chaque valeur de chaque controle ; etat Multi/Mod FX parcouru)
let rt = 0, rtBad = 0;
for (let i = 0; i < CTL.length; i++) {
  const c = CTL[i], combos = c.sub === 'multi' ? [0, 1, 2] : c.sub === 'mfx' ? [0, 1, 2, 3, 4] : [0];
  for (const st of combos) {
    if (c.sub) call(c.sub === 'multi' ? 'u' : 'u', CTL.findIndex(x => x.id === (c.sub === 'multi' ? 'multi-type' : 'mfx-type')), st);
    const N = c.t === 's' ? vm.runInContext(`nSub(CTL[${i}])`, sandbox) : (c.t === 'e' ? c.N : 128);
    const top = c.t === 'k' || c.t === 'n' ? 127 : N - 1;
    for (let v = 0; v <= top; v += (top > 40 ? 9 : 1)) {
      ctx.out.length = 0; call('u', i, v); const m = ctx.out.find(o => o[0] === 0)[1];
      if (m[0] !== 0xB0 || m[1] !== c.cc || m[2] > 127) { rtBad++; ko(`${c.id} message ${m}`); continue; }
      ctx.sets[c.n] = undefined; for (const b of m) call('msg_int', b);
      if (ctx.sets[c.n] !== v) { rtBad++; if (rtBad < 6) ko(`${c.id} ${v} -> CC ${m[2]} -> ${ctx.sets[c.n]}`); } else rt++;
    }
  }
}
rtBad ? ko(`${rtBad} aller-retour en echec`) : ok(`${rt} aller-retour CC coherents`);
// 3) coherence des CC avec le codec de l'editeur (memes zones)
let cc = 0; for (const c of CTL) { const p = C.byId[c.id]; if (p.cc !== c.cc) ko('cc ' + c.id); else cc++; } ok(`${cc} numeros de CC identiques a params.js`);
// 4) visibilite initiale : seuls les objets du 1er onglet sont montres
const hid = pj.boxes.filter(b => b.box.hidden).length; hid > 0 ? ok(`${hid} objets caches au depart (onglets 2+)`) : ko('rien de cache');
console.log(bad ? `\n${bad} ANOMALIE(S)` : '\nTOUT OK'); process.exit(bad ? 1 : 0);
