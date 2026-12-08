'use strict';
/* Genere max-device/MinilogueXD_LiteControler_<version>.amxd (device Max for Live MIDI, onglets) a partir de renderer/params.js + codec.js
   (une seule source pour l'editeur et le device). Usage : node tools/gen_max_device.js [version]   (defaut : v1) */
const fs = require('fs'), path = require('path');
global.window = global;
const R = p => path.join(__dirname, '..', 'renderer', p);
require(R('params.js')); const C = require(R('codec.js')); const XD = global.XD;
const VERSION = process.argv[2] || 'v1', OUT = path.join(__dirname, '..', 'max-device', `MinilogueXD_LiteControler_${VERSION}.amxd`);
const TABS = [['Osc', ['VCO 1', 'VCO 2', 'VCO 1+2', 'Multi Engine', 'Mixer']], ['Filtre / EG', ['Filter', 'Amp EG', 'EG']], ['LFO / Mod FX', ['LFO', 'Mod FX']], ['Delay / Reverb', ['Delay', 'Reverb']], ['Voix', ['Voice']]];
const SEC_TAB = {}; TABS.forEach(([, s], t) => s.forEach(x => { SEC_TAB[x] = t; }));
const TABKEY = { osc: 0, filt: 1, mod: 2, fx: 3, voice: 4 };

// ---------------------------------------------------------------- inventaire : tous les parametres qui ont un CC
const SUBS = { 'multi-sel': 'multi', 'mfx-sub': 'mfx' };
const MIXLAB = { 'mix-vco1': 'VCO1', 'mix-vco2': 'VCO2', 'mix-multi': 'Multi' };
const shortName = p => MIXLAB[p.id] || (p.name.replace(/^(VCO \d |Multi |Mod FX |Delay |Reverb )/, '') || p.name).slice(0, 11);
const ctls = [];
for (const p of C.PARAMS) {
  if (p.cc === undefined) continue;
  const sub = SUBS[p.id] || '', row = { p, sec: p.sec, sub };
  if (sub) { row.kind = 0; row.t = 's'; row.lo = 0; row.hi = 15; row.N = 0; row.o = p.sw.br.map(b => XD.F[b.f].o); row.s = 1; row.w = XD.F[p.sw.on].o; row.wb = p.sw.bias || 0; row.b = 0; }
  else if (p.sw) { row.kind = 0; row.t = 'k'; row.lo = 0; row.hi = 127; row.N = 0; row.o = p.sw.br.map(b => XD.F[b.f].o); row.s = 2; row.w = XD.F[p.sw.on].o; row.wb = p.sw.bias || 0; row.b = 0; }
  else if (p.k === 'k' || p.k === 'n') { row.kind = 0; row.t = p.k; row.lo = 0; row.hi = 127; row.N = 0; row.o = [XD.F[p.f].o]; row.s = XD.F[p.f].s; row.w = -1; row.wb = 0; row.b = 0; }
  else { const N = p.hi - p.lo + 1; row.N = N; row.t = 'e'; row.kind = N > 2 ? 1 : 2; row.lo = 0; row.hi = N - 1; row.en = p.lab.slice(); row.o = [XD.F[p.f].o]; row.s = 1; row.w = -1; row.wb = 0; row.b = p.bias || 0; }
  if (!(row.sec in SEC_TAB)) throw new Error('section sans onglet : ' + row.sec);
  ctls.push(row);
}
const bySec = {}; ctls.forEach((c, i) => (bySec[c.sec] = bySec[c.sec] || []).push(i));

// ---------------------------------------------------------------- geometrie
const W = 1000, H = 169, CW = 52, GAP = 4, Y0 = 24, ROW_Y = [38, 100], MARG = 4;
function pack(ids) {
  const occ = [[], []], pos = []; let maxc = 0;
  for (const i of ids) {
    const w = ctls[i].kind === 1 ? 2 : 1; let done = false;
    for (let col = 0; !done; col++) for (let r = 0; r < 2 && !done; r++) {
      let free = true; for (let k = 0; k < w; k++) if (occ[r][col + k]) free = false;
      if (free) { for (let k = 0; k < w; k++) occ[r][col + k] = true; pos.push({ i, col, row: r, w }); maxc = Math.max(maxc, col + w); done = true; }
    }
  }
  return { pos, cols: maxc };
}

// ---------------------------------------------------------------- boites Max
const boxes = [], lines = []; let nid = 1; const nextId = () => 'obj-' + (nid++);
const add = b => { b.id = nextId(); boxes.push({ box: b }); return b.id; };
let px = 0, py = 400; const patchRect = (w, h) => { const r = [px, py, w, h]; px += w + 12; if (px > 3600) { px = 0; py += 70; } return r; };
const link = (s, so, d, di) => lines.push({ patchline: { destination: [d, di], source: [s, so] } });
const WHITE = [1, 1, 1, 1], BG = [0.16, 0.13, 0.09, 1];
const tabNames = [];
const dialColors = { activedialcolor: [0.95, 0.55, 0.1, 1], activeneedlecolor: [1, 1, 1, 1], focusbordercolor: [0.95, 0.55, 0.1, 1], textcolor: [1, 1, 1, 1] };
const savedColors = o => Object.fromEntries(Object.keys(o).map(k => [k, { expression: '' }]));
const vo = (name, short_, extra) => ({ valueof: Object.assign({ parameter_initial_enable: 0, parameter_visible: 2, parameter_longname: name, parameter_modmode: 0, parameter_shortname: short_ }, extra) });
const mkComment = (text, rect, size, hidden, name, just) => add(Object.assign({ maxclass: 'comment', numinlets: 1, numoutlets: 0, fontname: 'Arial', fontsize: size, fontface: 1, text, textcolor: WHITE, patching_rect: patchRect(60, 18), presentation: 1, presentation_rect: rect }, just !== undefined ? { textjustification: just } : {}, hidden ? { hidden: 1 } : {}, name ? { varname: name } : {}));
const mkPanel = (rect, hidden, name) => add(Object.assign({ maxclass: 'panel', background: 0, bgcolor: [0, 0, 0, 0], bordercolor: [1, 1, 1, 1], border: 2, rounded: 0, mode: 0, numinlets: 1, numoutlets: 0, patching_rect: patchRect(20, 20), presentation: 1, presentation_rect: rect, ignoreclick: 1 }, hidden ? { hidden: 1 } : {}, name ? { varname: name } : {}));
add({ maxclass: 'panel', background: 1, bgcolor: BG, border: 0, rounded: 0, mode: 0, numinlets: 1, numoutlets: 0, patching_rect: [0, 0, 10, 10], presentation: 1, presentation_rect: [0, 0, W, H] });

const prependIds = [];
function placeControl(i, x, y, cellW, hidden, names) {
  const c = ctls[i], nm = 'c' + i, ln = 'l' + i, lab = shortName(c.p);
  names.push(ln, nm); mkComment(lab, [x, y, cellW, 11], 8, hidden, ln, 1);
  const base = { numinlets: 1, parameter_enable: 1, varname: nm, presentation: 1, patching_rect: patchRect(50, 50) }, hid = hidden ? { hidden: 1 } : {};
  let id;
  if (c.kind === 0) id = add(Object.assign({ maxclass: 'live.dial', numoutlets: 2, outlettype: ['', 'float'], showname: 0, shownumber: 1 }, dialColors, base, { saved_attribute_attributes: Object.assign(savedColors(dialColors), vo(c.p.id, lab, { parameter_mmin: c.lo, parameter_mmax: c.hi, parameter_type: 1, parameter_unitstyle: 0 })), presentation_rect: [x + 4, y + 11, 44, 48] }, hid));
  else if (c.kind === 1) id = add(Object.assign({ maxclass: 'live.menu', numoutlets: 3, outlettype: ['', '', 'float'], activebgcolor: [0, 0, 0, 1], bordercolor: [0.95, 0.55, 0.1, 1], focusbordercolor: [1, 1, 1, 1], textcolor: WHITE }, base, { saved_attribute_attributes: Object.assign(savedColors({ activebgcolor: 1, bordercolor: 1, focusbordercolor: 1, textcolor: 1 }), vo(c.p.id, lab, { parameter_enum: c.en, parameter_mmax: c.en.length - 1, parameter_type: 2 })), presentation_rect: [x + 1, y + 14, cellW - 2, 18] }, hid));
  else id = add(Object.assign({ maxclass: 'live.toggle', numoutlets: 1, outlettype: [''], activecolor: [0.95, 0.55, 0.1, 1] }, base, { saved_attribute_attributes: Object.assign(savedColors({ activecolor: 1 }), vo(c.p.id, lab, { parameter_enum: ['off', 'on'], parameter_mmax: 1, parameter_type: 2 })), presentation_rect: [x + cellW / 2 - 10, y + 18, 20, 20] }, hid));
  const pre = add({ maxclass: 'newobj', text: `prepend u ${i}`, numinlets: 2, numoutlets: 1, outlettype: [''], fontname: 'Arial Bold', fontsize: 10, patching_rect: patchRect(80, 20) });
  link(id, 0, pre, 0); prependIds.push(pre);
}
const report = [];
TABS.forEach(([tname, secs], t) => {
  const hidden = t !== 0, names = []; let x = MARG;
  secs.forEach((s, si) => {
    const { pos, cols } = pack(bySec[s]), w = cols * CW + 6, pn = `p${t}_${si}`, hn = `h${t}_${si}`;
    names.push(pn, hn); mkPanel([x, Y0, w, H - Y0 - 3], hidden, pn); mkComment(s, [x + 3, Y0 + 1, w - 6, 12], 9, hidden, hn, 0);
    for (const q of pos) placeControl(q.i, x + 3 + q.col * CW, ROW_Y[q.row], q.w * CW, hidden, names);
    x += w + GAP;
  });
  report.push(`${tname}: ${secs.length} sections, largeur ${x}`); if (x > W - 2) report.push(`!! ${tname} TROP LARGE ${x}`);
  tabNames.push(names);
});

// ---- en-tete
const tabId = add({ maxclass: 'live.tab', numinlets: 1, numoutlets: 3, outlettype: ['', '', 'float'], parameter_enable: 1, varname: 'tabs', fontsize: 9, num_lines_patching: 1, num_lines_presentation: 1, saved_attribute_attributes: vo('Onglets', 'Onglets', { parameter_enum: TABS.map(t => t[0]), parameter_mmax: TABS.length - 1, parameter_type: 2 }), presentation: 1, presentation_rect: [MARG, 2, TABS.length * 90, 20], patching_rect: patchRect(200, 20) });
const nameId = add({ maxclass: 'comment', numinlets: 1, numoutlets: 0, fontname: 'Arial', fontsize: 13, fontface: 1, text: '—', textcolor: WHITE, presentation: 1, presentation_rect: [TABS.length * 90 + 14, 2, 260, 20], patching_rect: patchRect(200, 20) });
const statId = add({ maxclass: 'comment', numinlets: 1, numoutlets: 0, fontname: 'Arial', fontsize: 9, text: 'minilogue xd LiteControler ' + VERSION, textcolor: [1, 0.85, 0.6, 1], presentation: 1, presentation_rect: [MARG, 150, W - 340, 14], patching_rect: patchRect(400, 20) });
const dumpId = add({ maxclass: 'comment', numinlets: 1, numoutlets: 0, fontname: 'Arial', fontsize: 9, text: 'Données dumpées : —', textcolor: [1, 0.85, 0.5, 1], presentation: 1, presentation_rect: [W - 330, 5, 166, 14], patching_rect: patchRect(160, 20) });
add({ maxclass: 'comment', numinlets: 1, numoutlets: 0, fontname: 'Arial', fontsize: 9, text: 'Canal', textcolor: WHITE, presentation: 1, presentation_rect: [W - 160, 5, 34, 14], patching_rect: patchRect(40, 20) });
const chMenu = add({ maxclass: 'live.menu', numinlets: 1, numoutlets: 3, outlettype: ['', '', 'float'], activebgcolor: [0, 0, 0, 1], bordercolor: [0.95, 0.55, 0.1, 1], focusbordercolor: [1, 1, 1, 1], textcolor: WHITE, parameter_enable: 1, varname: 'midich', saved_attribute_attributes: Object.assign(savedColors({ activebgcolor: 1, bordercolor: 1, focusbordercolor: 1, textcolor: 1 }), vo('Canal MIDI', 'Canal', { parameter_visible: 1, parameter_enum: Array.from({ length: 16 }, (_, i) => String(i + 1)), parameter_mmax: 15, parameter_type: 2 })), presentation: 1, presentation_rect: [W - 124, 3, 44, 18], patching_rect: patchRect(50, 20) });

// ---- logique
const code = fs.readFileSync(path.join(__dirname, 'max_device.tpl.js'), 'utf-8');
const rows = ctls.map((c, i) => ({ n: 'c' + i, id: c.p.id, k: c.kind, t: c.t, lo: c.lo, hi: c.hi, cc: c.p.cc, b: c.b, N: c.N, o: c.o, s: c.s, w: c.w, wb: c.wb, sub: c.sub }));
const js = code.replace('__CTL__', JSON.stringify(rows)).replace('__TABS__', JSON.stringify(tabNames)).replace('__MT__', String(XD.F['MULTI TYPE'].o)).replace('__FT__', String(XD.F['MOD FX TYPE'].o)).replace('__BUILD__', 'build ' + new Date().toISOString().slice(5, 16).replace('T', ' '));
new Function('inlets', 'outlets', 'outlet', 'Dict', 'Task', js.replace(/^inlets = 1;\noutlets = 5;/m, ''));   // controle de syntaxe
const vm = add({ maxclass: 'v8.codebox', filename: '', numinlets: 1, numoutlets: 5, outlettype: ['', '', '', '', ''], fontname: 'Arial Bold', fontsize: 10, patching_rect: [40, 120, 700, 220], code: js });
const mk = (text, n, o, ot, r) => add({ maxclass: 'newobj', text, numinlets: n, numoutlets: o, outlettype: ot, fontname: 'Arial Bold', fontsize: 10, patching_rect: r });
const midiin = mk('midiin', 1, 1, [''], [40, 40, 50, 20]), midiout = mk('midiout', 1, 0, [], [40, 380, 55, 20]), lb = mk('loadbang', 1, 1, ['bang'], [200, 40, 60, 20]);
const thisp = mk('thispatcher', 1, 2, ['', ''], [560, 380, 80, 20]), pTab = mk('prepend tab', 2, 1, [''], [300, 40, 80, 20]), pCh = mk('prepend chan', 2, 1, [''], [400, 40, 90, 20]);
link(midiin, 0, midiout, 0); link(midiin, 0, vm, 0); link(lb, 0, vm, 0); link(tabId, 0, pTab, 0); link(pTab, 0, vm, 0); link(chMenu, 0, pCh, 0); link(pCh, 0, vm, 0);
prependIds.forEach(p => link(p, 0, vm, 0));
link(vm, 0, midiout, 0); link(vm, 1, nameId, 0); link(vm, 2, statId, 0); link(vm, 3, thisp, 0); link(vm, 4, dumpId, 0);

// ---- verifications structurelles
const ids = new Set(boxes.map(b => b.box.id)); if (ids.size !== boxes.length) throw new Error('ids dupliques');
for (const l of lines) { const { source: s, destination: d } = l.patchline; if (!ids.has(s[0]) || !ids.has(d[0])) throw new Error('ligne orpheline'); }
const vn = boxes.map(b => b.box.varname).filter(Boolean); if (new Set(vn).size !== vn.length) throw new Error('varname dupliques');
if (boxes.filter(b => /^c\d+$/.test(b.box.varname || '')).length !== ctls.length) throw new Error('controles non tous places');
const used = new Set(); tabNames.forEach(n => n.forEach(v => { if (!vn.includes(v)) throw new Error('nom inconnu ' + v); if (used.has(v)) throw new Error('nom en double ' + v); used.add(v); }));

const patcher = {
  fileversion: 1, appversion: { major: 9, minor: 1, revision: 4, architecture: 'x64', modernui: 1 }, classnamespace: 'box',
  rect: [60, 100, 1400, 800], openrect: [0, 0, W, H], openrectmode: 0, openinpresentation: 1, default_fontsize: 10, default_fontname: 'Arial Bold', gridsize: [8, 8],
  statusbarvisible: 0, boxanimatetime: 500, boxes, lines, parameters: Object.assign(Object.fromEntries(boxes.filter(b => b.box.parameter_enable === 1).map(b => [b.box.id, [b.box.saved_attribute_attributes.valueof.parameter_longname, b.box.saved_attribute_attributes.valueof.parameter_shortname, 0]])), { parameterbanks: { 0: { index: 0, name: '', parameters: ['-', '-', '-', '-', '-', '-', '-', '-'], buttons: ['-', '-', '-', '-', '-', '-', '-', '-'] } }, inherited_shortname: 1 }),
  latency: 0, is_mpe: 0, external_mpe_tuning_enabled: 0, minimum_live_version: '', minimum_max_version: '', platform_compatibility: 0,
  project: { version: 1, creationdate: 2082844798, modificationdate: 2082844798, viewrect: [0, 0, 300, 500], autoorganize: 1, hideprojectwindow: 1, showdependencies: 1, autolocalize: 0, contents: { patchers: {} }, layout: {}, searchpath: {}, detailsvisible: 0, amxdtype: 1835887981, readonly: 1, devpathtype: 0, devpath: '.', sortmode: 0, viewmode: 0, includepackages: 0 },
  autosave: 0, bgcolor: [0, 0, 0, 1], saved_attribute_attributes: { locked_bgcolor: { expression: '' } }, oscreceiveudpport: 0
};
const json = Buffer.from(JSON.stringify({ patcher }, null, 1).replace(/\n/g, '\r\n') + '\0', 'utf-8');
const head = Buffer.alloc(16); head.write('ampf', 0, 'latin1'); head.writeUInt32LE(4, 4); head.write('mmmm', 8, 'latin1'); head.write('ptch', 12, 'latin1');
const len = Buffer.alloc(4); len.writeUInt32LE(json.length);
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, len, json]));
console.log(report.join('\n')); console.log(`${ctls.length} controles, ${boxes.length} boites, ${lines.length} liaisons -> ${OUT} (${Math.round(fs.statSync(OUT).size / 1024)} Ko)`);
