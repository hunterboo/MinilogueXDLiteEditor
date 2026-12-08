'use strict';
/* minilogue xd Editor Lite - editeur de programmes + controleur MIDI (CC) + edition directe du programme en cours */
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
const APP_VERSION = '0.1.4';
const { PARAMS } = Codec;
const TAB_ORDER = ['osc', 'filt', 'mod', 'fx', 'voice'];
const N_PROG = 500;
const SELECTORS = new Set(['multi-type', 'mfx-type']);   // leur changement modifie les libelles / champs d'autres controles

// ---------------------------------------------------------------- etat
const store = { patches: {}, orig: {}, current: null, lastDump: null };   // lastDump : date ISO du dernier dump recu du synthe (lue par le device Max)   // patches[n] = Uint8Array(1024), n = 0..499
const live = {};
let sel = 0, tab = 'osc', filter = '';
let midi = { access: null, inp: null, out: null };
let pendingDump = null, fetching = false, abortFetch = false, streamSink = null;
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
  for (const n of Object.keys(store.patches).map(Number).sort((a, b) => a - b)) patches[String(n).padStart(3, '0')] = Codec.toObj(store.patches[n]);
  return JSON.stringify({ version: 1, app: 'MinilogueXDEditorLite ' + APP_VERSION, lastDump: store.lastDump, count: Object.keys(patches).length, patches }, null, 2);
}
function loadStoreJson(text) {
  const j = JSON.parse(text); let n = 0; store.lastDump = j.lastDump || null;
  for (const [k, v] of Object.entries(j.patches || {})) {
    const d = Codec.fromObj(v); if (!Codec.isProg(d)) continue;
    const i = parseInt(k, 10); store.patches[i] = d; store.orig[i] = Uint8Array.from(d); n++;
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
  if (streamSink && c.kind === 'prog') { streamSink(c); return; }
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
  midi.inp = a.inputs.get($('#midiIn').value) || null; midi.out = a.outputs.get($('#midiOut').value) || null;
  if (midi.inp) midi.inp.onmidimessage = onMidi;
}
async function initMidi() {
  try { midi.access = await navigator.requestMIDIAccess({ sysex: true }); midi.access.onstatechange = bindPorts; bindPorts(); }
  catch (e) { $('#midiState').textContent = I18N.M().midiDenied + e.message; }
}
// choix d'un programme : Bank Select (CC32 = banque 0..4, le CC0 est ignore par le synthe) + Program Change 0..99
function selectOnSynth(n) { midi.out.send([0xB0 | chan(), 32, Math.floor(n / 100)]); midi.out.send([0xC0 | chan(), n % 100]); synthBank = Math.floor(n / 100); }
async function readCurrent() {
  if (!midi.inp || !midi.out) { $('#lastIn').textContent = I18N.M().fetchNoSynth; return null; }
  midi.out.send(Codec.requestCurrent(chan()));
  const r = await waitDump(2000); if (!r) return null;
  store.current = { raw: r.data }; store.orig.CUR = Uint8Array.from(r.data); bufSel = 'CUR'; select('CUR'); return r.data;
}

// ---------------------------------------------------------------- recuperation de toute la banque
// Mode rapide : « Program Data Dump Request » (SysEx 0x1C) par numero de programme, sans changer de programme sur le synthe (comme le fait,
// d'apres sa duree, le Sound Librarian de Korg). Mode lent (repli) : Bank Select + Program Change + « Current Program Data Dump Request ».
// Le mode rapide n'est retenu que si le synthe repond a la demande du programme 0 en annoncant bien le numero 0.
async function askProgram(n, ms) {
  midi.out.send(Codec.requestProgram(n, chan()));
  const r = await waitDump(ms); return r && r.kind === 'prog' ? r : null;
}
// Mode flux : le Sound Librarian de Korg obtient les 500 programmes en ~21 s a raison d'un dump 0x4C toutes les 42 ms, sans Program Change
// et sans requete visible entre deux dumps (captures MidiView). Le declencheur exact n'est pas connu : on essaie les messages observes au demarrage
// du Librarian (Korg « Search Device Request » F0 42 50 00 0C F7, puis Identity Request universelle), en ecoutant passivement les dumps.
const TRIGGERS = [
  { id: 'search', msgs: [[0xF0, 0x42, 0x50, 0x00, 0x12, 0xF7], [0xF0, 0x42, 0x50, 0x00, 0x12, 0xF7]] },   // deux demandes a ~100 ms, comme le Librarian
  { id: 'identity', msgs: [[0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7]] },
  { id: 'search+identity', msgs: [[0xF0, 0x42, 0x50, 0x00, 0x12, 0xF7], [0xF0, 0x7E, 0x00, 0x06, 0x01, 0xF7]] },
];
async function tryStream(M) {
  const got = new Map(); let last = 0;
  streamSink = c => { if (c.n >= 0 && c.n < N_PROG) { got.set(c.n, c.data); last = Date.now(); $('#lastIn').textContent = M.fetchModeStream + ' — ' + M.fetchProgress(got.size, got.size); } };
  try {
    for (const t of TRIGGERS) {
      if (abortFetch) break;
      for (const m of t.msgs) { midi.out.send(m); await sleep(100); }
      const t1 = Date.now(); while (!got.size && Date.now() - t1 < 2500 && !abortFetch) await sleep(50);
      if (got.size) { while (got.size < N_PROG && Date.now() - last < 2500 && !abortFetch) await sleep(100); return { got, trig: t.id }; }
    }
  } finally { streamSink = null; }
  return null;
}
async function fetchBank() {
  const M = I18N.M();
  if (fetching) { abortFetch = true; return; }
  if (!midi.inp || !midi.out) { $('#lastIn').textContent = M.fetchNoSynth; return; }
  if (!confirm(M.fetchConfirm)) return;
  fetching = true; abortFetch = false; $('#btnFetch').textContent = M.btnFetchStop;
  let ok = 0, ko = 0, fast = false, t0 = Date.now(), diag = '', mode = '';
  const keep = (n, d) => { store.patches[n] = d; store.orig[n] = Uint8Array.from(d); store.lastDump = new Date().toISOString(); ok++; if (n % 25 === 0) buildList(); };
  const st = await tryStream(M), have = new Set();
  if (st) { mode = M.fetchModeStream + ' (' + st.trig + ')'; for (const [n, d] of st.got) { keep(n, d); have.add(n); } buildList(); }
  let probe = null;
  if (have.size < N_PROG && !abortFetch) {
    probe = await askProgram(have.has(0) ? Math.min(...[...Array(N_PROG).keys()].filter(k => !have.has(k))) : 0, 1500);
    const pn = have.has(0) ? Math.min(...[...Array(N_PROG).keys()].filter(k => !have.has(k))) : 0;
    if (probe && probe.n === pn) fast = true; else diag = probe ? M.fetchNumMismatch(probe.n) : M.fetchNoDirect;
    mode = (mode ? mode + ' + ' : '') + (fast ? M.fetchModeFast : M.fetchModeSlow);
  }
  for (let n = 0; n < N_PROG && !abortFetch && have.size < N_PROG; n++) {
    if (have.has(n)) continue;
    $('#lastIn').textContent = mode + ' — ' + M.fetchProgress(n + 1, ok);
    let d = null;
    if (fast) {
      for (let t = 0; t < 3 && !d && !abortFetch; t++) { const r = (probe && probe.n === n && t === 0) ? probe : await askProgram(n, 800); if (r && r.n === n) d = r.data; }
    } else {
      for (let t = 0; t < 2 && !d && !abortFetch; t++) { selectOnSynth(n); await sleep(120); midi.out.send(Codec.requestCurrent(chan())); const r = await waitDump(1500); if (r) d = r.data; }
    }
    if (d) keep(n, d); else ko++;
  }
  if (!fast && have.size < N_PROG) bufSel = N_PROG - 1;
  fetching = false; $('#btnFetch').textContent = M.btnFetch;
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
  for (const p of PARAMS) if (p.tab === tab) (secs[p.sec] = secs[p.sec] || []).push(p);
  for (const [name, ps] of Object.entries(secs)) {
    const s = el('div', 'sec'); s.appendChild(el('h3', '', M.secs[name] || name));
    for (const p of ps) { const c = control(p, raw); s.appendChild(c); refs[p.id].set(Codec.read(p, raw)); }
    panel.appendChild(s);
  }
  refreshMeta();
}

// ---------------------------------------------------------------- import / export / cablage
function addMessages(msgs) { let n = 0; for (const m of msgs) { const c = Codec.classify(m); if (c && c.kind === 'prog') { store.patches[c.n] = c.data; store.orig[c.n] = Uint8Array.from(c.data); n++; } } return n; }
const download = (name, bytes) => { if (window.api) return window.api.saveSyx(name, bytes, I18N.lang()); const a = el('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click(); };
function wire() {
  $('#btnImport').onclick = async () => {
    const M = I18N.M(); const r = window.api ? await window.api.openSyx(I18N.lang()) : null; if (!r || !r.ok) return;
    const n = addMessages(Codec.splitSyx(new Uint8Array(r.data)));
    $('#lastIn').textContent = n ? M.imported(n, r.name) : M.importNone;
    if (n) { persist(); if (!rawOf(sel)) sel = Math.min(...Object.keys(store.patches).map(Number)); render(); }
  };
  $('#btnExport').onclick = () => {
    const out = []; for (const n of Object.keys(store.patches).map(Number).sort((a, b) => a - b)) out.push(...Codec.buildProgram(store.patches[n], n, chan()));
    download('minilogueXD_bank.syx', Uint8Array.from(out));
  };
  $('#btnCur').onclick = async () => { const d = await readCurrent(); if (!d) $('#lastIn').textContent = I18N.M().empty; };
  $('#btnFetch').onclick = fetchBank; $('#btnStore').onclick = storeModified;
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
