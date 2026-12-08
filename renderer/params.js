'use strict';
/* Minilogue XD : disposition du programme (1024 octets, 8 bits) et table des parametres.
   Disposition = suite de champs little-endian (B = 1 octet, H = 2 octets) ; les decalages sont calcules, pas saisis.
   Sources : parseur public mnlgxd.py (gekart), tutoriel Cycling'74 « Building a Synthesizer Editor with JavaScript » (decalages
   verifies : nom 4-15, Portamento 17, VCO 1 Level 54-55, Mod FX Type 89) et device Max « Performer » de l'utilisateur (numeros de CC).
   Les entrees marquees q:1 sont des hypotheses non validees sur synthe (cf. README). */
(function (root) {
  const LAYOUT = `MAGIC|4;PROGRAM NAME|12;OCTAVE|B;PORTAMENTO|B;KEY TRIG|B;VOICE MODE DEPTH|H;VOICE MODE TYPE|B;VCO 1 WAVE|B;VCO 1 OCTAVE|B;VCO 1 PITCH|H;VCO 1 SHAPE|H;VCO 2 WAVE|B;VCO 2 OCTAVE|B;VCO 2 PITCH|H;VCO 2 SHAPE|H;SYNC|B;RING|B;CROSS MOD DEPTH|H;MULTI TYPE|B;SELECT NOISE|B;SELECT VPM|B;SELECT USER|B;SHAPE NOISE|H;SHAPE VPM|H;SHAPE USER|H;SHIFT SHAPE NOISE|H;SHIFT SHAPE VPM|H;SHIFT SHAPE USER|H;VCO 1 LEVEL|H;VCO 2 LEVEL|H;MULTI LEVEL|H;CUTOFF|H;RESONANCE|H;CUTOFF DRIVE|B;CUTOFF KEYBOARD TRACK|B;AMP EG ATTACK|H;AMP EG DECAY|H;AMP EG SUSTAIN|H;AMP EG RELEASE|H;EG ATTACK|H;EG DECAY|H;EG INT|H;EG TARGET|B;LFO WAVE|B;LFO MODE|B;LFO RATE|H;LFO INT|H;LFO TARGET|B;MOD FX ON OFF|B;MOD FX TYPE|B;MOD FX CHORUS|B;MOD FX ENSEMBLE|B;MOD FX PHASER|B;MOD FX FLANGER|B;MOD FX USER|B;MOD FX TIME|H;MOD FX DEPTH|H;DELAY FX ON OFF|B;DELAY SUB TYPE|B;DELAY TIME|H;DELAY DEPTH|H;REVERB FX ON OFF|B;REVERB SUB TYPE|B;REVERB TIME|H;REVERB DEPTH|H;X+ BEND RANGE|B;X- BEND RANGE|B;Y+ ASSIGN|B;Y+ RANGE|B;Y- ASSIGN|B;Y- RANGE|B;CV IN MODE|B;CV IN1 ASSIGN|B;CV IN1 RANGE|B;CV IN2 ASSIGN|B;CV IN2 RANGE|B;MICRO TUNING|B;SCALE KEY|B;PROGRAM TUNING|B;LFO KEY SYNC|B;LFO VOICE SYNC|B;LFO TARGET OSC|B;CUTOFF VELOCITY|B;AMP VELOCITY|B;MULTI OCTAVE|B;MULTI ROUTING|B;EG LEGATO|B;PORTAMENTO MODE|B;PORTAMENTO BPM SYNC|B;PROGRAM LEVEL|B;VPM PARAM1|B;VPM PARAM2|B;VPM PARAM3|B;VPM PARAM4|B;VPM PARAM5|B;VPM PARAM6|B;USER PARAM1|B;USER PARAM2|B;USER PARAM3|B;USER PARAM4|B;USER PARAM5|B;USER PARAM6|B;USER PARAM TYPE|H;PROGRAM TRANSPOSE|B;DELAY DRY WET|H;REVERB DRY WET|H;MIDI AFTER TOUCH ASSIGN|B`;
  const F = {}; let off = 0;
  for (const e of LAYOUT.split(';')) { const [n, t] = e.split('|'); const s = t === 'B' ? 1 : t === 'H' ? 2 : +t; F[n] = { o: off, s }; off += s; }
  const PROG_LEN = 1024, SEQ_START = off;   // au-dela : bloc sequenceur (PRED, SQ, pas, mouvements) conserve tel quel

  const L = {
    wave: ['SQR', 'TRI', 'SAW'], oct: ["16'", "8'", "4'", "2'"], multi: ['NOISE', 'VPM', 'USER'],
    eg: ['CUTOFF', 'PITCH 2', 'PITCH'], lfoMode: ['1-SHOT', 'NORMAL', 'BPM'], lfoTgt: ['CUTOFF', 'SHAPE', 'PITCH'],
    drive: ['0%', '50%', '100%'], key: ['0%', '50%', '100%'], onoff: ['Off', 'On'],
    voice: ['ARP', 'CHORD', 'UNISON', 'POLY'],
    noise: ['HIGH', 'LOW', 'PEAK', 'DECIM'],
    vpm: ['SIN1', 'SIN2', 'SIN3', 'SIN4', 'SAW1', 'SAW2', 'SQU1', 'SQU2', 'FAT1', 'FAT2', 'AIR1', 'AIR2', 'DECAY1', 'DECAY2', 'CREEP', 'THROAT'],
    user: Array.from({ length: 16 }, (_, i) => 'USER' + (i + 1)),
    mfx: ['CHORUS', 'ENSEMBLE', 'PHASER', 'FLANGER', 'USER'],
    chorus: ['STEREO', 'LIGHT', 'DEEP', 'TRIPHASE', 'HARMONIC', 'MONO', 'FEEDBACK', 'VIBRATO'],
    ens: ['STEREO', 'LIGHT', 'MONO'],
    phaser: ['STEREO', 'FAST', 'ORANGE', 'SMALL', 'SMALL RESO', 'BLACK', 'FORMANT', 'TWINKLE'],
    flanger: ['STEREO', 'LIGHT', 'MONO', 'HIGH SWEEP', 'MID SWEEP', 'PAN SWEEP', 'MONO SWEEP', 'TRIPHASE'],
    muser: Array.from({ length: 16 }, (_, i) => 'USER' + (i + 1)),
    delay: ['STEREO', 'MONO', 'PING PONG', 'HIPASS', 'TAPE', 'ONE TAP', 'STEREO BPM', 'MONO BPM', 'PING BPM', 'HIPASS BPM', 'TAPE BPM', 'DOUBLING', 'USER1', 'USER2', 'USER3', 'USER4', 'USER5', 'USER6', 'USER7', 'USER8'],
    reverb: ['HALL', 'SMOOTH', 'ARENA', 'PLATE', 'ROOM', 'EARLY REF', 'SPACE', 'RISER', 'SUBMARINE', 'HORROR', 'USER1', 'USER2', 'USER3', 'USER4', 'USER5', 'USER6', 'USER7', 'USER8'],
    lfoOsc: ['ALL', 'VCO1+VCO2', 'VCO2', 'MULTI'], octProg: ['-2', '-1', '0', '+1', '+2']
  };
  const rng = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  // k : kind. 'k' = bouton 10 bits (champ H, 0..1023, CC 7 bits mis a l'echelle) ; 'e' = liste (champ B) ; 'n' = nombre 7 bits (champ B)
  // f : champ ; cc : numero de CC (absent = SysEx seul) ; bias : valeur SysEx = valeur affichee + bias ; q : 1 = hypothese a valider
  // sw : le champ depend d'un autre (Multi Engine : type -> bruit/VPM/user ; Mod FX : type -> sous-type)
  const P = [
    // ---- OSC
    { id: 'vco1-wave', name: 'VCO 1 Wave', tab: 'osc', sec: 'VCO 1', k: 'e', f: 'VCO 1 WAVE', cc: 50, lab: L.wave },
    { id: 'vco1-oct', name: 'VCO 1 Octave', tab: 'osc', sec: 'VCO 1', k: 'e', f: 'VCO 1 OCTAVE', cc: 48, lab: L.oct },
    { id: 'vco1-pitch', name: 'VCO 1 Pitch', tab: 'osc', sec: 'VCO 1', k: 'k', f: 'VCO 1 PITCH', cc: 34, fmt: 'cents', def: 512 },
    { id: 'vco1-shape', name: 'VCO 1 Shape', tab: 'osc', sec: 'VCO 1', k: 'k', f: 'VCO 1 SHAPE', cc: 36 },
    { id: 'vco2-wave', name: 'VCO 2 Wave', tab: 'osc', sec: 'VCO 2', k: 'e', f: 'VCO 2 WAVE', cc: 51, lab: L.wave },
    { id: 'vco2-oct', name: 'VCO 2 Octave', tab: 'osc', sec: 'VCO 2', k: 'e', f: 'VCO 2 OCTAVE', cc: 49, lab: L.oct },
    { id: 'vco2-pitch', name: 'VCO 2 Pitch', tab: 'osc', sec: 'VCO 2', k: 'k', f: 'VCO 2 PITCH', cc: 35, fmt: 'cents', def: 512 },
    { id: 'vco2-shape', name: 'VCO 2 Shape', tab: 'osc', sec: 'VCO 2', k: 'k', f: 'VCO 2 SHAPE', cc: 37 },
    { id: 'sync', name: 'Sync', tab: 'osc', sec: 'VCO 1+2', k: 'e', f: 'SYNC', cc: 80, lab: L.onoff, toggle: true },
    { id: 'ring', name: 'Ring', tab: 'osc', sec: 'VCO 1+2', k: 'e', f: 'RING', cc: 81, lab: L.onoff, toggle: true },
    { id: 'cross', name: 'Cross Mod Depth', tab: 'osc', sec: 'VCO 1+2', k: 'k', f: 'CROSS MOD DEPTH', cc: 41 },
    { id: 'multi-type', name: 'Multi Engine', tab: 'osc', sec: 'Multi Engine', k: 'e', f: 'MULTI TYPE', cc: 53, lab: L.multi },
    { id: 'multi-sel', name: 'Multi Type', tab: 'osc', sec: 'Multi Engine', k: 'e', cc: 103, q: 1, sw: { on: 'MULTI TYPE', br: [{ f: 'SELECT NOISE', lab: L.noise }, { f: 'SELECT VPM', lab: L.vpm }, { f: 'SELECT USER', lab: L.user }] } },
    { id: 'multi-shape', name: 'Multi Shape', tab: 'osc', sec: 'Multi Engine', k: 'k', cc: 54, sw: { on: 'MULTI TYPE', br: [{ f: 'SHAPE NOISE' }, { f: 'SHAPE VPM' }, { f: 'SHAPE USER' }] } },
    { id: 'multi-shift', name: 'Multi Shift Shape', tab: 'osc', sec: 'Multi Engine', k: 'k', cc: 104, q: 1, sw: { on: 'MULTI TYPE', br: [{ f: 'SHIFT SHAPE NOISE' }, { f: 'SHIFT SHAPE VPM' }, { f: 'SHIFT SHAPE USER' }] } },
    { id: 'multi-oct', name: 'Multi Octave', tab: 'osc', sec: 'Multi Engine', k: 'e', f: 'MULTI OCTAVE', lab: L.oct },
    { id: 'mix-vco1', name: 'VCO 1 Level', tab: 'osc', sec: 'Mixer', k: 'k', f: 'VCO 1 LEVEL', cc: 39 },
    { id: 'mix-vco2', name: 'VCO 2 Level', tab: 'osc', sec: 'Mixer', k: 'k', f: 'VCO 2 LEVEL', cc: 40 },
    { id: 'mix-multi', name: 'Multi Level', tab: 'osc', sec: 'Mixer', k: 'k', f: 'MULTI LEVEL', cc: 33 },
    // ---- FILTRE / ENVELOPPES
    { id: 'cutoff', name: 'Cutoff', tab: 'filt', sec: 'Filter', k: 'k', f: 'CUTOFF', cc: 43, def: 1023 },
    { id: 'reso', name: 'Resonance', tab: 'filt', sec: 'Filter', k: 'k', f: 'RESONANCE', cc: 44 },
    { id: 'drive', name: 'Drive', tab: 'filt', sec: 'Filter', k: 'e', f: 'CUTOFF DRIVE', cc: 84, lab: L.drive },
    { id: 'keytrk', name: 'Key Track', tab: 'filt', sec: 'Filter', k: 'e', f: 'CUTOFF KEYBOARD TRACK', cc: 83, lab: L.key },
    { id: 'cutoff-vel', name: 'Cutoff Velocity', tab: 'filt', sec: 'Filter', k: 'n', f: 'CUTOFF VELOCITY', lo: 0, hi: 127 },
    { id: 'amp-a', name: 'Attack', tab: 'filt', sec: 'Amp EG', k: 'k', f: 'AMP EG ATTACK', cc: 16 },
    { id: 'amp-d', name: 'Decay', tab: 'filt', sec: 'Amp EG', k: 'k', f: 'AMP EG DECAY', cc: 17 },
    { id: 'amp-s', name: 'Sustain', tab: 'filt', sec: 'Amp EG', k: 'k', f: 'AMP EG SUSTAIN', cc: 18 },
    { id: 'amp-r', name: 'Release', tab: 'filt', sec: 'Amp EG', k: 'k', f: 'AMP EG RELEASE', cc: 19 },
    { id: 'amp-vel', name: 'Amp Velocity', tab: 'filt', sec: 'Amp EG', k: 'n', f: 'AMP VELOCITY', lo: 0, hi: 127 },
    { id: 'eg-a', name: 'Attack', tab: 'filt', sec: 'EG', k: 'k', f: 'EG ATTACK', cc: 20 },
    { id: 'eg-d', name: 'Decay', tab: 'filt', sec: 'EG', k: 'k', f: 'EG DECAY', cc: 21 },
    { id: 'eg-int', name: 'Intensity', tab: 'filt', sec: 'EG', k: 'k', f: 'EG INT', cc: 22, fmt: 'egint', def: 512 },
    { id: 'eg-tgt', name: 'Target', tab: 'filt', sec: 'EG', k: 'e', f: 'EG TARGET', cc: 23, lab: L.eg },
    { id: 'eg-legato', name: 'EG Legato', tab: 'filt', sec: 'EG', k: 'e', f: 'EG LEGATO', lab: L.onoff, toggle: true },
    // ---- LFO / MOD FX
    { id: 'lfo-wave', name: 'Wave', tab: 'mod', sec: 'LFO', k: 'e', f: 'LFO WAVE', cc: 57, lab: L.wave },
    { id: 'lfo-mode', name: 'Mode', tab: 'mod', sec: 'LFO', k: 'e', f: 'LFO MODE', cc: 58, lab: L.lfoMode },
    { id: 'lfo-rate', name: 'Rate', tab: 'mod', sec: 'LFO', k: 'k', f: 'LFO RATE', cc: 24 },
    { id: 'lfo-int', name: 'Intensity', tab: 'mod', sec: 'LFO', k: 'k', f: 'LFO INT', cc: 26, fmt: 'egint', def: 512 },
    { id: 'lfo-tgt', name: 'Target', tab: 'mod', sec: 'LFO', k: 'e', f: 'LFO TARGET', cc: 56, lab: L.lfoTgt },
    { id: 'lfo-osc', name: 'Target OSC', tab: 'mod', sec: 'LFO', k: 'e', f: 'LFO TARGET OSC', lab: L.lfoOsc },
    { id: 'lfo-keysync', name: 'Key Sync', tab: 'mod', sec: 'LFO', k: 'e', f: 'LFO KEY SYNC', lab: L.onoff, toggle: true },
    { id: 'lfo-voicesync', name: 'Voice Sync', tab: 'mod', sec: 'LFO', k: 'e', f: 'LFO VOICE SYNC', lab: L.onoff, toggle: true },
    { id: 'mfx-on', name: 'Mod FX On', tab: 'mod', sec: 'Mod FX', k: 'e', f: 'MOD FX ON OFF', cc: 92, lab: L.onoff, toggle: true },
    { id: 'mfx-type', name: 'Mod FX Type', tab: 'mod', sec: 'Mod FX', k: 'e', f: 'MOD FX TYPE', cc: 88, lab: L.mfx, bias: 1 },
    { id: 'mfx-sub', name: 'Mod FX Sub Type', tab: 'mod', sec: 'Mod FX', k: 'e', cc: 96, q: 1, sw: { on: 'MOD FX TYPE', bias: 1, br: [{ f: 'MOD FX CHORUS', lab: L.chorus }, { f: 'MOD FX ENSEMBLE', lab: L.ens }, { f: 'MOD FX PHASER', lab: L.phaser }, { f: 'MOD FX FLANGER', lab: L.flanger }, { f: 'MOD FX USER', lab: L.muser }] } },
    { id: 'mfx-time', name: 'Mod FX Time', tab: 'mod', sec: 'Mod FX', k: 'k', f: 'MOD FX TIME', cc: 28 },
    { id: 'mfx-depth', name: 'Mod FX Depth', tab: 'mod', sec: 'Mod FX', k: 'k', f: 'MOD FX DEPTH', cc: 29 },
    // ---- DELAY / REVERB
    { id: 'dly-on', name: 'Delay On', tab: 'fx', sec: 'Delay', k: 'e', f: 'DELAY FX ON OFF', cc: 93, lab: L.onoff, toggle: true },
    { id: 'dly-type', name: 'Delay Type', tab: 'fx', sec: 'Delay', k: 'e', f: 'DELAY SUB TYPE', cc: 89, q: 1, lab: L.delay },
    { id: 'dly-time', name: 'Delay Time', tab: 'fx', sec: 'Delay', k: 'k', f: 'DELAY TIME', cc: 105 },
    { id: 'dly-depth', name: 'Delay Depth', tab: 'fx', sec: 'Delay', k: 'k', f: 'DELAY DEPTH', cc: 106 },
    { id: 'dly-mix', name: 'Delay Dry/Wet', tab: 'fx', sec: 'Delay', k: 'k', f: 'DELAY DRY WET', cc: 107 },
    { id: 'rev-on', name: 'Reverb On', tab: 'fx', sec: 'Reverb', k: 'e', f: 'REVERB FX ON OFF', cc: 94, lab: L.onoff, toggle: true },
    { id: 'rev-type', name: 'Reverb Type', tab: 'fx', sec: 'Reverb', k: 'e', f: 'REVERB SUB TYPE', cc: 90, q: 1, lab: L.reverb },
    { id: 'rev-time', name: 'Reverb Time', tab: 'fx', sec: 'Reverb', k: 'k', f: 'REVERB TIME', cc: 108 },
    { id: 'rev-depth', name: 'Reverb Depth', tab: 'fx', sec: 'Reverb', k: 'k', f: 'REVERB DEPTH', cc: 109 },
    { id: 'rev-mix', name: 'Reverb Dry/Wet', tab: 'fx', sec: 'Reverb', k: 'k', f: 'REVERB DRY WET', cc: 110 },
    // ---- VOIX / PROGRAMME
    { id: 'voice-type', name: 'Voice Mode', tab: 'voice', sec: 'Voice', k: 'e', f: 'VOICE MODE TYPE', cc: 52, q: 1, lab: L.voice, bias: 1 },
    { id: 'voice-depth', name: 'Voice Mode Depth', tab: 'voice', sec: 'Voice', k: 'k', f: 'VOICE MODE DEPTH', cc: 27 },
    { id: 'porta', name: 'Portamento', tab: 'voice', sec: 'Voice', k: 'n', f: 'PORTAMENTO', cc: 5, lo: 0, hi: 127 },
    { id: 'porta-mode', name: 'Portamento Mode', tab: 'voice', sec: 'Voice', k: 'e', f: 'PORTAMENTO MODE', q: 1, lab: ['AUTO', 'ON'] },
    { id: 'porta-bpm', name: 'Portamento BPM Sync', tab: 'voice', sec: 'Voice', k: 'e', f: 'PORTAMENTO BPM SYNC', lab: L.onoff, toggle: true },
    { id: 'key-trig', name: 'Key Trig', tab: 'voice', sec: 'Voice', k: 'e', f: 'KEY TRIG', lab: L.onoff, toggle: true },
    { id: 'prog-oct', name: 'Octave', tab: 'voice', sec: 'Program', k: 'e', f: 'OCTAVE', lab: L.octProg },
    { id: 'prog-trans', name: 'Transpose', tab: 'voice', sec: 'Program', k: 'n', f: 'PROGRAM TRANSPOSE', lo: 1, hi: 25, def: 13, lab: rng(25, i => (i - 12 > 0 ? '+' : '') + (i - 12)) },
    { id: 'prog-level', name: 'Program Level', tab: 'voice', sec: 'Program', k: 'n', f: 'PROGRAM LEVEL', lo: 0, hi: 127, q: 1 },
    { id: 'bend-up', name: 'X+ Bend Range', tab: 'voice', sec: 'Joystick', k: 'n', f: 'X+ BEND RANGE', lo: 0, hi: 12 },
    { id: 'bend-dn', name: 'X- Bend Range', tab: 'voice', sec: 'Joystick', k: 'n', f: 'X- BEND RANGE', lo: 0, hi: 12 }
  ];
  // valeurs par defaut des bornes + resolution des champs
  for (const p of P) {
    if (p.k === 'k') { p.lo = 0; p.hi = 1023; if (p.def === undefined) p.def = 0; }
    else if (p.k === 'e') { p.lo = 0; p.hi = (p.lab ? p.lab.length : (p.sw && p.sw.br[0].lab ? Math.max(...p.sw.br.map(b => b.lab.length)) : 2)) - 1; p.def = 0; }
    else if (p.def === undefined) p.def = 0;
    if (p.f && !F[p.f]) throw new Error('champ inconnu ' + p.f);
  }
  root.XD = { F, LAYOUT_END: SEQ_START, PROG_LEN, PARAMS: P, L };
  root.PARAMS = P;
})(typeof window !== 'undefined' ? window : globalThis);
