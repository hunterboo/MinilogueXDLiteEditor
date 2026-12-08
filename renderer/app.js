'use strict';
/* minilogue xd Editor Lite - editeur de programmes + controleur MIDI (CC) + edition directe du programme en cours */
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
const APP_VERSION = '0.1.8';
const { PARAMS } = Codec;
const TAB_GROUPS = { A: ['voice', 'osc'], B: ['filt', 'mod', 'fx'] };   // onglets affiches -> groupes de params.js
const TAB_ORDER = Object.keys(TAB_GROUPS);
const N_PROG = 500;
const SELECTORS = new Set(['multi-type', 'mfx-type']);   // leur changement modifie les libelles / champs d'autres controles

// ---------------------------------------------------------------- etat
const store = { patches: {}, orig: {}, current: null, lastDump: null };   // lastDump : date ISO du dernier dump recu du synthe (lue par le device Max)   // patches[n] = Uint8Array(1024), n = 0..499
const live = {};
let sel = 0, tab = 'A', filter = '';
let midi = { access: null, inp: null, out: null };
let pendingDump = null, fetching = false, abortFetch = false, searchHook = null;
let bufSel = null;                         // programme que le tampon d'edition du synthe est cense contenir
let synthBank = 0;                         // derniere banque (CC32) vue
const lastSent = {};                       // anti-boucle : horodatage du dernier envoi par parametre
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitDump = ms => new Promise(res => { const f = v => { clearTimeout(t); res(v); }; const t = setTimeout(() => { if (pendingDump === f) { pendingDump = null; res(null); } }, ms); pendingDump = f; });
const rawOf = k => k === 'CUR' ? (store.current && store.current.raw) : store.patches[k];
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
const isMod = k => { const a = rawOf(k), o = store.orig[k]; return !!(a && o && !same(a, o)); };
const numTxt = k => k === 'CUR' ? '▶' : String(k + 1).padStart(3, '0');

// ---------------------------------------------------------------- stockage JSON
function storeJson() {
  const patches = {};
  // hex = version de l'editeur ; synth = version du synthe, seulement si elle differe (modification ou import pas encore enregistres)
  for (const n of Object.keys(store.patches).map(Number).sort((a, b) => a - b)) {
    const o = Codec.toObj(store.patches[n]); if (isMod(n)) o.synth = Codec.toObj(store.orig[n]).hex;
    patches[String(n).padStart(3, '0')] = o;
  }
  return JSON.stringify({ version: 1, app: 'MinilogueXDEditorLite ' + APP_VERSION, lastDump: store.lastDump, count: Object.keys(patches).length, patches }, null, 2);
}
function loadStoreJson(text) {
  const j = JSON.parse(text); let n = 0; store.lastDump = j.lastDump || null;
  for (const [k, v] of Object.entries(j.patches || {})) {
    const d = Codec.fromObj(v); if (!Codec.isProg(d)) continue;
    const i = parseInt(k, 10); store.patches[i] = d; n++;
    const o = v.synth ? Codec.fromObj({ hex: v.synth }) : null; store.orig[i] = o && Codec.isProg(o) ? o : Uint8Array.from(d);
  }
  return n;
}
async function persist() {
  const M = I18N.M();
  if (!window.api) { $('#storeState').textContent = M.storeBrowser; return; }
  const r = await window.api.writeStore(storeJson());
  $('#storeState').textContent = r.ok ? M.storeSaved(Object.keys(store.patches).length, r.path) : M.storeFail(r.error);
}
let saveTimer = null; const persistSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 1200); };

// ---------------------------------------------------------------- MIDI
const chan = () => +$('#midiCh').value - 1;
function sendBytes(bytes, label) {
  if (!midi.out) { $('#lastOut').textContent = I18N.M().noOut; return false; }
  midi.out.send(bytes);
  if (label) $('#lastOut').textContent = I18N.M().msgOut(label);
  return true;
}
// Edition directe : le tampon d'edition du synthe (programme en cours) suit l'editeur. Si le tampon contient un autre programme
// que celui qu'on edite, on y envoie d'abord le programme complet ; ensuite chaque modification part en CC.
function liveSync(k) {
  const r = rawOf(k); if (!r || !midi.out) return false;
  midi.out.send(Codec.buildCurrent(r, chan())); bufSel = k;
  $('#lastOut').textContent = I18N.M().liveBuffer(Codec.nameOf(r) || numTxt(k)); return true;
}
function sendParam(p, v) {
  if (!$('#live').checked) return;
  if (!midi.out) { $('#lastOut').textContent = I18N.M().noOut; return; }
  const raw = rawOf(sel); if (!raw) return;
  if (bufSel !== sel) { liveSync(sel); return; }
  for (const m of Codec.messages(p, v, chan(), raw)) midi.out.send(m);
  lastSent[p.id] = Date.now();
  $('#lastOut').textContent = I18N.M().msgOut(`${p.name} = ${Codec.labelOf(p, v, raw)}${p.cc !== undefined ? ' (CC ' + p.cc + ')' : ''}`);
}
function onMidi(ev) {
  const d = ev.data, M = I18N.M();
  if (d[0] === 0xF0 && d[1] === 0x42 && d[2] === 0x50 && d[3] === 0x01) { if (searchHook) searchHook(ev.target || midi.inp, d); return; }   // Search Device Reply
  if (d[0] === 0xF0) { handleSysex(d); return; }
  const st = d[0] & 0xF0; if ((d[0] & 0x0F) !== chan() || st < 0x80 || st > 0xEF) return;
  if (st === 0xC0) {
    const n = synthBank * 100 + d[1];
    $('#lastIn').textContent = M.msgIn('Program Change ' + (n + 1)); bufSel = n < N_PROG ? n : bufSel;
    if ($('#follow').checked && n < N_PROG) select(n, true);
  } else if (st === 0xB0) {
    if (d[1] === 32) { if (d[2] <= 4) synthBank = d[2]; return; }
    if (d[1] === 0) return;
    const p = Codec.byCC[d[1]]; if (!p || !$('#syncIn').checked) return;
    applyIncoming(p, d[2]);
  }
}
// Un CC du synthe (potard tourne) met a jour l'affichage comme une edition utilisateur, SANS renvoi MIDI.
function applyIncoming(p, cc) {
  if (Date.now() - (lastSent[p.id] || 0) < 300) return;
  const key = (bufSel !== null && rawOf(bufSel)) ? bufSel : sel, raw = rawOf(key); if (!raw) return;
  const v = Codec.clamp(p, Codec.fromCC(p, cc, raw), raw);
  const changed = Codec.write(p, raw, v);
  if (changed) { persistSoon(); if (key === sel) refreshMeta(); else buildList(); }
  if (key === sel) { if (SELECTORS.has(p.id) && changed) render(); else if (refs[p.id]) refs[p.id].set(v, true); $('#lastIn').textContent = I18N.M().msgIn(`${p.name} = ${Codec.labelOf(p, v, raw)}`); }
}
function handleSysex(d) {
  const M = I18N.M(), c = Codec.classify(d);
  if (!c) return;
  if (pendingDump) { const f = pendingDump; pendingDump = null; f({ ...c }); return; }
  if (c.kind === 'prog') { store.lastDump = new Date().toISOString(); store.patches[c.n] = c.data; store.orig[c.n] = Uint8Array.from(c.data); buildList(); persistSoon(); $('#lastIn').textContent = M.msgIn('SysEx ' + numTxt(c.n)); if (sel === c.n) render(); return; }
  store.current = { raw: c.data }; store.orig.CUR = Uint8Array.from(c.data); bufSel = 'CUR';
  $('#lastIn').textContent = M.gotCurrent(Codec.nameOf(c.data)); select('CUR');
}
function bindPorts() {
  const a = midi.access; if (!a) return; const M = I18N.M();
  const fill = (sel_, ports) => {
    const cur = sel_.value; sel_.innerHTML = '';
    for (const p of ports) { const o = el('option', '', p.name); o.value = p.id; sel_.appendChild(o); }
    if (ports.length) { const m = [...sel_.options].find(o => o.value === cur) || [...sel_.options].find(o => /minilogue/i.test(o.text)) || sel_.options[0]; sel_.value = m.value; }
  };
  const ins = [...a.inputs.values()], outs = [...a.outputs.values()];
  fill($('#midiIn'), ins); fill($('#midiOut'), outs);
  $('#midiState').textContent = (ins.length || outs.length) ? M.midiOk(ins.length, outs.length) : M.midiNone;
  pickPorts();
}
function pickPorts() {
  const a = midi.access; if (!a) return;
  if (midi.inp) midi.inp.onmidimessage = null;
  midi.inp = a.inputs.get($('#midiIn').value) || null; midi.out = a.outputs.get($('#midiOut').value) || null; if ($('#btnResend')) $('#btnResend').disabled = !isMod(sel) || !midi.out;
  if (midi.inp) midi.inp.onmidimessage = onMidi;
}
async function initMidi() {
  try { midi.access = await navigator.requestMIDIAccess({ sysex: true }); midi.access.onstatechange = bindPorts; bindPorts(); detectSynth(); }
  catch (e) { $('#midiState').textContent = I18N.M().midiDenied + e.message; }
}
// choix d'un programme : Bank Select (CC32 = banque 0..4, le CC0 est ignore par le synthe) + Program Change 0..99
function selectOnSynth(n) { midi.out.send([0xB0 | chan(), 32, Math.floor(n / 100)]); midi.out.send([0xC0 | chan(), n % 100]); synthBank = Math.floor(n / 100); }

// ---------------------------------------------------------------- detection du synthe (comme le Sound Librarian de Korg)
// Capture USB du Librarian (dec. 2026) : il envoie « Search Device Request » F0 42 50 00 <echo> F7 sur chaque port de sortie, avec un
// numero d'echo different par port. Seul le 2e port USB du minilogue xd (moteur sonore ; « MIDIOUT2 (minilogue xd) » avec le pilote
// Windows standard) repond F0 42 50 01 <canal global> <echo> 51 01 ... F7. Le 1er port est la prise MIDI OUT : un SysEx envoye la ne
// parvient pas au synthe. On ne sonde que les ports dont le nom contient « minilogue » (sous Windows, ouvrir un port le bloque pour
// les autres logiciels : on ne touche pas a ceux des autres instruments).
const isXdPort = p => /minilogue/i.test(p.name || '');
async function detectSynth(ms = 500) {
  const a = midi.access; if (!a) return null;
  const outs = [...a.outputs.values()].filter(p => isXdPort(p) || p === midi.out);
  const ins = [...a.inputs.values()].filter(p => isXdPort(p) || p === midi.inp);
  if (!outs.length || !ins.length) return null;
  let found = null;
  searchHook = (i, d) => {
    if (found || d[6] !== 0x51) return;                         // 0x51 = famille minilogue xd
    const o = outs[d[5] - 0x10];
    if (o) found = { out: o, inp: i, ch: d[4] & 0x0F, fw: d.length > 12 ? `${d[10]}.${String(d[12]).padStart(2, '0')}` : '?' };
  };
  // l'entree deja selectionnee garde onMidi (qui transmet les reponses a searchHook) ; les autres ecoutent le temps de la detection
  const listen = i => ev => { const d = ev.data; if (d[0] === 0xF0 && d[1] === 0x42 && d[2] === 0x50 && d[3] === 0x01 && searchHook) searchHook(i, d); };
  for (const i of ins) if (i !== midi.inp) i.onmidimessage = listen(i);
  try {
    for (let rep = 0; rep < 2 && !found; rep++) {             // deux salves, comme le Librarian
      outs.forEach((o, k) => { try { o.send([0xF0, 0x42, 0x50, 0x00, 0x10 + k, 0xF7]); } catch (e) { /* port occupe par un autre logiciel */ } });
      const t = Date.now(); while (!found && Date.now() - t < ms) await sleep(20);
    }
  } finally { searchHook = null; for (const i of ins) if (i !== midi.inp) i.onmidimessage = null; }
  if (found) {
    $('#midiIn').value = found.inp.id; $('#midiOut').value = found.out.id; $('#midiCh').value = found.ch + 1;
    try { localStorage.setItem('mxd.ch', found.ch + 1); } catch (e) {}
  }
  pickPorts();
  if (found) $('#midiState').textContent = I18N.M().synthFound(found.out.name, found.ch + 1, found.fw);
  return found;
}

// ---------------------------------------------------------------- recuperation de toute la banque
// Mode rapide = ce que fait le Sound Librarian (capture USB) : « Program Data Dump Request » F0 42 3g 00 01 51 1C <n LSB> <n MSB> F7,
// reponse 0x4C (1024 octets codes en 1171), puis requete suivante des la reponse recue : ~42 ms par programme, ~21 s pour les 500,
// sans Program Change. Repli (mode lent) : Bank Select + Program Change + « Current Program Data Dump Request ».
async function askProgram(n, ms) {
  midi.out.send(Codec.requestProgram(n, chan()));
  const r = await waitDump(ms); return r && r.kind === 'prog' ? r : null;
}
async function fetchBank() {
  const M = I18N.M();
  if (fetching) { abortFetch = true; return; }
  if (!midi.access) { $('#lastIn').textContent = M.fetchNoSynth; return; }
  if (!confirm(M.fetchConfirm)) return;
  fetching = true; abortFetch = false; $('#btnFetch').textContent = M.btnFetchStop;
  let ok = 0, ko = 0, fast = false, t0 = Date.now(), diag = '', mode = '';
  try {
    $('#lastIn').textContent = M.detecting;
    const det = await detectSynth();
    if (!midi.inp || !midi.out) { $('#lastIn').textContent = M.fetchNoSynth; return; }
    if (!det) diag = M.notDetected;
    const keep = (n, d) => { store.patches[n] = d; store.orig[n] = Uint8Array.from(d); store.lastDump = new Date().toISOString(); ok++; if (n % 25 === 0) buildList(); };
    const probe = await askProgram(0, 1500);
    if (probe && probe.n === 0) fast = true; else diag = (diag ? diag + ' — ' : '') + (probe ? M.fetchNumMismatch(probe.n) : M.fetchNoDirect);
    mode = fast ? M.fetchModeFast : M.fetchModeSlow;
    for (let n = 0; n < N_PROG && !abortFetch; n++) {
      $('#lastIn').textContent = mode + ' — ' + M.fetchProgress(n + 1, ok);
      let d = null;
      if (fast) {
        for (let t = 0; t < 3 && !d && !abortFetch; t++) { const r = (n === 0 && t === 0) ? probe : await askProgram(n, 800); if (r && r.n === n) d = r.data; }
      } else {
        for (let t = 0; t < 2 && !d && !abortFetch; t++) { selectOnSynth(n); await sleep(120); midi.out.send(Codec.requestCurrent(chan())); const r = await waitDump(1500); if (r) d = r.data; }
      }
      if (d) keep(n, d); else ko++;
    }
    if (!fast) bufSel = N_PROG - 1;
  } finally {
    fetching = false; $('#btnFetch').textContent = M.btnFetch;
  }
  const secs = Math.round((Date.now() - t0) / 1000);
  $('#lastIn').textContent = (abortFetch ? M.fetchStopped(ok) : M.fetchDone(ok, ko)) + ` (${mode}, ${secs} s)` + (diag ? ' — ' + diag : '');
  buildList(); persistSoon(); render();
}

// ---------------------------------------------------------------- enregistrement des programmes modifies dans la memoire du synthe
const modifiedList = () => Object.keys(store.patches).map(Number).filter(n => isMod(n)).sort((a, b) => a - b);
function updateStoreBtn() { const n = modifiedList().length, b = $('#btnStore'); if (!b) return; b.textContent = I18N.M().btnStore + (n ? I18N.M().storeCount(n) : ''); b.disabled = !n; }
const nameOfKey = k => { const r = rawOf(k); return r ? Codec.nameOf(r) : ''; };
async function storeModified() {
  const M = I18N.M(), mods = modifiedList();
  if (!mods.length) { $('#lastOut').textContent = M.storeNone; return; }
  if (!midi.inp || !midi.out) { $('#lastOut').textContent = M.storeNoSynth; return; }
  const list = mods.slice(0, 15).map(n => numTxt(n) + ' ' + nameOfKey(n)).join(', ') + (mods.length > 15 ? ' …' : '');
  if (!confirm(M.storeConfirm(mods.length, list))) return;
  let bakPath = '';   // 1) sauvegarde des versions precedentes (celles du synthe)
  if (window.api && window.api.writeBackup) {
    const out = []; for (const n of mods) out.push(...Codec.buildProgram(store.orig[n], n, chan()));
    const d = new Date(), pad = x => String(x).padStart(2, '0');
    const r = await window.api.writeBackup(`MXD_avant-store_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.syx`, Uint8Array.from(out));
    if (!r.ok) { $('#lastOut').textContent = M.storeFail(r.error); return; } bakPath = r.path;
  }
  fetching = true; $('#btnStore').disabled = true;
  for (let i = 0; i < mods.length; i++) { $('#lastOut').textContent = M.storeProgress(i + 1, mods.length); midi.out.send(Codec.buildProgram(store.patches[mods[i]], mods[i], chan())); await sleep(400); }
  let ok = 0; const bad = [];   // 3) verification par relecture
  for (let i = 0; i < mods.length; i++) {
    const n = mods[i]; $('#lastOut').textContent = M.storeVerify(i + 1, mods.length);
    let d = null; for (let t = 0; t < 2 && !d; t++) { selectOnSynth(n); await sleep(150); midi.out.send(Codec.requestCurrent(chan())); const r = await waitDump(1500); if (r) d = r.data; }
    if (d && same(d, store.patches[n])) { store.orig[n] = Uint8Array.from(store.patches[n]); ok++; } else bad.push(numTxt(n));
  }
  fetching = false; $('#lastOut').textContent = M.storeDone(ok, bad.length, bad.join(', '), bakPath);
  persistSoon(); buildList(); render();
}

// ---------------------------------------------------------------- liste des programmes
function buildList() {
  updateStoreBtn();
  const ul = $('#list'); ul.innerHTML = ''; const f = filter.toLowerCase();
  const keys = ['CUR', ...Array.from({ length: N_PROG }, (_, i) => i)];
  for (const k of keys) {
    if (k === 'CUR' && !store.current) continue;
    const nm = nameOfKey(k);
    if (!nm && f) continue;
    if (!nm && k !== sel && Object.keys(store.patches).length) continue;   // programmes inconnus masques
    if (f && !(nm.toLowerCase().includes(f) || numTxt(k) === f || String(k + 1) === f)) continue;
    const li = el('li', (k === sel ? 'sel ' : '') + (nm ? '' : 'empty ') + (isMod(k) ? 'mod' : ''));
    li.appendChild(el('b', '', numTxt(k))); li.appendChild(el('span', '', nm || '—'));
    if (isMod(k)) li.appendChild(el('i', '', ' ●'));
    li.onclick = () => userSelect(k);
    ul.appendChild(li);
  }
}
function select(k) {
  sel = k; buildList(); render();
  const li = $('#list li.sel'); if (li) li.scrollIntoView({ block: 'nearest' });
}
// clic de l'utilisateur dans la liste : le synthe passe sur ce programme (Bank Select + PC) ; si la version locale differe de celle du synthe, on l'envoie
function userSelect(k) {
  select(k);
  if (!$('#live').checked || typeof k !== 'number' || !midi.out) return;
  selectOnSynth(k); bufSel = k; $('#lastOut').textContent = I18N.M().msgOut(`Bank ${Math.floor(k / 100)} + PC ${k % 100} (${numTxt(k)})`);
  if (isMod(k)) setTimeout(() => { if (sel === k) liveSync(k); }, 150);
}
function refreshMeta() {
  const raw = rawOf(sel), M = I18N.M();
  $('#pnum').textContent = sel === 'CUR' ? '▶' : M.patchNo(sel + 1);
  const pn = $('#pname'); if (document.activeElement !== pn) pn.value = raw ? Codec.nameOf(raw) : '';
  pn.disabled = !raw; $('#pmod').textContent = isMod(sel) ? '● ' + M.modified : '';
  $('#btnRevert').disabled = !isMod(sel);
  $('#btnResend').disabled = !isMod(sel) || !midi.out;
  buildList();
}

// ---------------------------------------------------------------- panneau de controles
const refs = {};
function valueOf(p) { const raw = rawOf(sel); return raw ? Codec.read(p, raw) : p.def; }
function setValue(p, v) {
  const raw = rawOf(sel); if (!raw) return;
  v = Codec.clamp(p, v, raw);
  if (Codec.write(p, raw, v)) { refreshMeta(); persistSoon(); }
  sendParam(p, v);
  if (SELECTORS.has(p.id)) render();
}
function control(p, raw) {
  const M = I18N.M(), box = el('div', 'ctl'); box.appendChild(el('div', 'n', p.name + (p.q ? ' (?)' : '')));
  const l = raw ? Codec.loc(p, raw) : { lo: p.lo, hi: p.hi, lab: p.lab };
  if (p.toggle) {
    box.className = 'ctl sw'; const b = el('button', 'tg', ''); box.appendChild(b);
    const set = v => { b.classList.toggle('on', v === 1); b.textContent = v === 1 ? 'ON' : 'OFF'; b._v = v; };
    b.onclick = () => { const v = b._v === 1 ? 0 : 1; set(v); setValue(p, v); };
    refs[p.id] = { set, box }; return box;
  }
  if (p.k === 'e' || (p.k === 'n' && l.lab && l.hi - l.lo < 30)) {
    box.className = 'ctl sw'; const s = document.createElement('select');
    for (let v = l.lo; v <= l.hi; v++) { const o = el('option', '', Codec.labelOf(p, v, raw)); o.value = v; s.appendChild(o); }
    s.onchange = () => setValue(p, +s.value); box.appendChild(s);
    refs[p.id] = { set: (v, fromMidi) => { s.value = v; if (fromMidi) flash(box); }, box }; return box;
  }
  const r = document.createElement('input'); r.type = 'range'; r.min = l.lo; r.max = l.hi; r.step = 1; r.title = M.dblReset;
  const val = el('div', 'v', '');
  r.oninput = () => { val.textContent = Codec.labelOf(p, +r.value, raw); setValue(p, +r.value); };
  r.ondblclick = () => { r.value = p.def; r.oninput(); };
  box.appendChild(r); box.appendChild(val);
  refs[p.id] = { set: (v, fromMidi) => { r.value = v; val.textContent = Codec.labelOf(p, v, rawOf(sel)); if (fromMidi) flash(box); }, box };
  return box;
}
function flash(box) { box.classList.add('rx'); clearTimeout(box._t); box._t = setTimeout(() => box.classList.remove('rx'), 400); }
function render() {
  const M = I18N.M(), panel = $('#panel'), tabs = $('#tabs');
  tabs.innerHTML = '';
  for (const t of TAB_ORDER) { const b = el('button', t === tab ? 'act' : '', M.tabs[t]); b.onclick = () => { tab = t; render(); }; tabs.appendChild(b); }
  panel.innerHTML = ''; for (const k of Object.keys(refs)) delete refs[k];
  const raw = rawOf(sel);
  if (!raw) { panel.appendChild(el('div', 'hint', M.empty)); refreshMeta(); return; }
  const secs = {};
  for (const g of TAB_GROUPS[tab]) for (const p of PARAMS) if (p.tab === g) (secs[p.sec] = secs[p.sec] || []).push(p);
  for (const [name, ps] of Object.entries(secs)) {
    const s = el('div', 'sec'); s.appendChild(el('h3', '', M.secs[name] || name));
    for (const p of ps) { const c = control(p, raw); s.appendChild(c); refs[p.id].set(Codec.read(p, raw)); }
    panel.appendChild(s);
  }
  refreshMeta();
}

// ---------------------------------------------------------------- import / export / cablage
// Import : la version du synthe connue (store.orig) est conservee ; un patch importe qui en differe apparait donc modifie et
// « Enregistrer les patchs modifies » le restaure dans le synthe. Sans version connue du synthe, le patch importe sert de reference.
function addMessages(msgs) {
  let n = 0, diff = 0;
  for (const m of msgs) {
    const c = Codec.classify(m); if (!c || c.kind !== 'prog') continue;
    store.patches[c.n] = c.data; if (!store.orig[c.n]) store.orig[c.n] = Uint8Array.from(c.data); n++;
  }
  for (const k of Object.keys(store.patches)) if (isMod(+k)) diff++;
  return { n, diff };
}
const download = (name, bytes) => { if (window.api) return window.api.saveSyx(name, bytes, I18N.lang()); const a = el('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click(); };
function wire() {
  $('#btnImport').onclick = async () => {
    const M = I18N.M(); const r = window.api ? await window.api.openSyx(I18N.lang()) : null; if (!r || !r.ok) return;
    const bytes = new Uint8Array(r.data), cap = Capture.isCapture(bytes);
    const { n, diff } = addMessages(cap ? Capture.sysex(bytes).map(m => m.data) : Codec.splitSyx(bytes));
    $('#lastIn').textContent = n ? M.imported(n, r.name, diff) : (cap ? M.importNoneCapture : M.importNone);
    if (n) { buildList(); persist(); if (!rawOf(sel)) sel = Math.min(...Object.keys(store.patches).map(Number)); render(); }
  };
  $('#btnExport').onclick = () => {
    const out = []; for (const n of Object.keys(store.patches).map(Number).sort((a, b) => a - b)) out.push(...Codec.buildProgram(store.patches[n], n, chan()));
    const d = new Date(), pad = x => String(x).padStart(2, '0');
    download(`minilogueXD_patchs_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.syx`, Uint8Array.from(out));
  };
  $('#btnDetect').onclick = async () => { const M = I18N.M(); $('#midiState').textContent = M.detecting; if (!(await detectSynth())) $('#midiState').textContent = M.notDetected; };
  $('#btnFetch').onclick = fetchBank; $('#btnStore').onclick = storeModified;
  $('#btnResend').onclick = () => { if (isMod(sel)) liveSync(sel); };
  $('#btnRevert').onclick = () => { const o = store.orig[sel]; if (o) { rawOf(sel).set(o); persistSoon(); render(); if ($('#live').checked) liveSync(sel); } };
  $('#pname').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('#pname').onblur = () => refreshMeta();
  $('#pname').oninput = e => { const r = rawOf(sel); if (r) { Codec.setName(r, e.target.value.slice(0, 12)); persistSoon(); buildList(); $('#pmod').textContent = isMod(sel) ? '● ' + I18N.M().modified : ''; } };
  $('#search').oninput = e => { filter = e.target.value.trim(); buildList(); };
  $('#midiIn').onchange = $('#midiOut').onchange = pickPorts;
  const ch = $('#midiCh'); for (let i = 1; i <= 16; i++) ch.appendChild(Object.assign(el('option', '', String(i)), { value: i }));
  try { ch.value = localStorage.getItem('mxd.ch') || 1; } catch (e) {} ch.onchange = () => { try { localStorage.setItem('mxd.ch', ch.value); } catch (e) {} };
  $('#langToggle').onclick = () => I18N.setLang(I18N.lang() === 'fr' ? 'en' : 'fr');
  I18N.onChange(() => { I18N.apply(); updateStoreBtn(); $('#langToggle').textContent = I18N.lang() === 'fr' ? 'EN' : 'FR'; render(); bindPorts(); });
}
(async function main() {
  wire(); I18N.apply(); $('#langToggle').textContent = I18N.lang() === 'fr' ? 'EN' : 'FR';
  if (window.api) { const r = await window.api.readStore(); if (r.ok) { try { loadStoreJson(r.text); } catch (e) { console.error(e); } } }
  const first = Object.keys(store.patches).map(Number).sort((a, b) => a - b)[0]; if (first !== undefined) sel = first;
  $('#foot').textContent = 'minilogue xd Editor Lite v' + APP_VERSION;
  buildList(); render(); initMidi();
})();
